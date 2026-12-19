import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Tabs, usePathname } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { countLowGlass } from '@/db/glassRepo';
import { SETTING, countEverything, getSetting, setSetting } from '@/db/settingsRepo';
import { countOpenShopping } from '@/db/shoppingRepo';
import { snapshotDatabase } from '@/db/snapshot';
import { welcomeIsDue } from '@/domain/welcome';
import { logError } from '@/lib/errorLog';
import { startSync } from '@/lib/sync/manager';
import { countLowSupplies } from '@/db/suppliesRepo';
import { onShoppingChanged } from '@/lib/shoppingCount';
import { jewels, type, useColors } from '@/theme/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const tabs: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Inventory', icon: 'layers-outline' },
  { name: 'shopping', title: 'Shopping', icon: 'cart-outline' },
  { name: 'projects', title: 'Projects', icon: 'color-palette-outline' },
  { name: 'gallery', title: 'Gallery', icon: 'images-outline' },
  { name: 'settings', title: 'Settings', icon: 'settings-outline' },
];

export default function TabLayout() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const toBuy = useToBuyCount();
  const welcome = useWelcomeDue();
  useOnLaunch();
  if (welcome) return <Redirect href="/welcome" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        // Taller than the default so the larger labels aren't clipped.
        tabBarStyle: {
          backgroundColor: c.surface,
          borderTopWidth: 0,
          height: 68 + insets.bottom,
          paddingTop: 4,
          paddingBottom: insets.bottom + 4,
        },
        tabBarBackground: () => <TabBackground />,
        tabBarItemStyle: { height: 58 },
        tabBarLabelStyle: { fontSize: type.small, fontWeight: '600', lineHeight: type.small * 1.3 },
      }}
    >
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarBadge: t.name === 'shopping' && toBuy > 0 ? toBuy : undefined,
            tabBarBadgeStyle: { backgroundColor: c.danger, color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
            tabBarAccessibilityLabel: t.name === 'shopping' && toBuy > 0 ? `Shopping, ${toBuy} to buy` : t.title,
            tabBarIcon: ({ color }) => <Ionicons name={t.icon} size={24} color={color as string} />,
          }}
        />
      ))}
      {/* Kathryn's kiln has its own app, so the kiln log waits. The screen stays for a future link to it. */}
      <Tabs.Screen name="kiln" options={{ href: null }} />
    </Tabs>
  );
}

const STRIP = [3, 2, 4, 2, 3];

/** The tab bar's ground, topped with a thin row of jewel-tone glass set in lead. */
function TabBackground() {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={{ flexDirection: 'row', height: 5, gap: 2, backgroundColor: c.lead }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {jewels.map((j, i) => (
          <View key={j} style={{ flex: STRIP[i], backgroundColor: j }} />
        ))}
      </View>
    </View>
  );
}

/** Things to buy: running-low supplies plus unchecked list items. Refreshes on every screen change. */
function useToBuyCount(): number {
  const db = useSQLiteContext();
  const pathname = usePathname();
  const [n, setN] = useState(0);
  const [bump, setBump] = useState(0);
  const refresh = useCallback(() => setBump((b) => b + 1), []);
  useEffect(() => {
    let alive = true;
    Promise.all([countLowSupplies(db), countLowGlass(db), countOpenShopping(db)]).then(([low, lowGlass, open]) => {
      if (alive) setN(low + lowGlass + open);
    });
    return () => {
      alive = false;
    };
  }, [db, pathname, bump]);
  useEffect(() => onShoppingChanged(refresh), [refresh]);
  return n;
}

const WEEK = 7 * 86_400_000;

/**
 * Whether to play the welcome: on every launch, before the tabs are drawn, so it comes
 * first instead of flashing the inventory and then jumping. Shown with a redirect rather
 * than a push buried in the launch tasks, where an error could swallow it.
 */
function useWelcomeDue(): boolean {
  const [due] = useState(welcomeIsDue);
  return due;
}

/** Once per launch: start syncing, and keep a weekly copy of the records. */
function useOnLaunch() {
  const db = useSQLiteContext();
  useEffect(() => {
    try {
      startSync(db);
    } catch (e) {
      logError(e, 'sync start');
    }
    (async () => {
      const [lastSnapshot, counts] = await Promise.all([getSetting(db, SETTING.lastSnapshotAt), countEverything(db)]);
      const due = !lastSnapshot || Date.now() - new Date(lastSnapshot).getTime() > WEEK;
      if (due && counts.glass + counts.supplies + counts.projects > 0 && (await snapshotDatabase(db, 'weekly'))) {
        await setSetting(db, SETTING.lastSnapshotAt, new Date().toISOString());
      }
    })().catch((e) => logError(e, 'weekly copy'));
  }, [db]);
}
