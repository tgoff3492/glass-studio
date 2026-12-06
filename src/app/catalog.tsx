import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Swatch } from '@/components/glass/Swatch';
import { Button, Chip, Column, Segmented } from '@/components/ui';
import { toggleWish, wishedIds } from '@/db/wishlistRepo';
import { browseCatalog, catalogId, familiesFor, ownedCatalogIds, type CatalogGlass, type CatalogMaker } from '@/domain/catalog';
import { COLOR_FAMILIES, colorFamily } from '@/domain/glass';
import { dataChanged } from '@/lib/dataChanged';
import { space, tapTarget, type, useColors } from '@/theme/theme';

const MAKERS: { value: CatalogMaker; label: string }[] = [
  { value: 'Bullseye', label: 'Bullseye · COE 90' },
  { value: 'Oceanside', label: 'Oceanside · COE 96' },
];

const swatchOf = (g: CatalogGlass) => g.hex ?? colorFamily(g.colorFamily)?.swatch ?? '#CCCCCC';

/** The makers' colours to browse and dream over, with a heart for the wish list. */
export default function CatalogScreen() {
  const db = useSQLiteContext();
  const c = useColors();
  const { width } = useWindowDimensions();
  const columns = Math.max(3, Math.min(6, Math.floor(Math.min(width, 1100) / 130)));
  const [maker, setMaker] = useState<CatalogMaker>('Bullseye');
  const [family, setFamily] = useState<string | null>(null);
  const [words, setWords] = useState('');
  const [wished, setWished] = useState<Set<string>>(new Set());
  const [owned, setOwned] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<CatalogGlass | null>(null);

  const load = useCallback(async () => {
    const [w, items] = await Promise.all([
      wishedIds(db),
      db.getAllAsync<{ manufacturer: string | null; product_code: string | null }>(
        'SELECT manufacturer, product_code FROM glass_items WHERE product_code IS NOT NULL',
        [],
      ),
    ]);
    setWished(w);
    setOwned(ownedCatalogIds(items));
  }, [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const families = useMemo(() => familiesFor(maker, COLOR_FAMILIES.map((f) => f.value)), [maker]);
  const glass = useMemo(() => browseCatalog(maker, family, words), [maker, family, words]);

  const heart = async (g: CatalogGlass) => {
    const on = await toggleWish(db, g);
    setWished((prev) => {
      const next = new Set(prev);
      if (on) next.add(catalogId(g));
      else next.delete(catalogId(g));
      return next;
    });
    dataChanged();
  };

  const addToInventory = (g: CatalogGlass) => {
    setOpen(null);
    const id = catalogId(g);
    router.push({ pathname: '/glass/new', params: { maker: g.maker, code: g.code, ...(wished.has(id) ? { wish: id } : {}) } });
  };

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <FlatList
        key={columns}
        data={glass}
        numColumns={columns}
        keyExtractor={catalogId}
        initialNumToRender={30}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        columnWrapperStyle={styles.gridRow}
        ListHeaderComponent={
          <Column style={styles.header}>
            <Segmented
              value={maker}
              options={MAKERS}
              onChange={(m) => {
                setMaker(m);
                setFamily(null);
              }}
            />
            <View style={[styles.search, { backgroundColor: c.input, borderColor: c.border }]}>
              <Ionicons name="search" size={22} color={c.muted} />
              <TextInput
                value={words}
                onChangeText={setWords}
                placeholder="Search by name or number"
                placeholderTextColor={c.muted}
                accessibilityLabel="Search colors"
                style={[styles.searchInput, { color: c.text }]}
                clearButtonMode="while-editing"
              />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {families.map((f) => {
                const fam = colorFamily(f);
                return (
                  <Chip key={f} label={fam?.label ?? f} swatch={fam?.swatch} selected={family === f} onPress={() => setFamily(family === f ? null : f)} />
                );
              })}
            </ScrollView>
            <Text style={[styles.hint, { color: c.muted }]}>
              Tap a color to add it to your wish list. Colors on screen are only a guide; the real glass can look different.
            </Text>
          </Column>
        }
        renderItem={({ item }) => (
          <Tile glass={item} columns={columns} wished={wished.has(catalogId(item))} owned={owned.has(catalogId(item))} onPress={() => setOpen(item)} />
        )}
        ListEmptyComponent={
          <Column style={styles.empty}>
            <Text style={[styles.body, { color: c.muted }]}>No colors match.</Text>
          </Column>
        }
      />
      <GlassSheet
        glass={open}
        wished={open ? wished.has(catalogId(open)) : false}
        owned={open ? owned.has(catalogId(open)) : false}
        onHeart={() => open && heart(open)}
        onAdd={() => open && addToInventory(open)}
        onClose={() => setOpen(null)}
      />
    </View>
  );
}

function Tile({ glass, columns, wished, owned, onPress }: { glass: CatalogGlass; columns: number; wished: boolean; owned: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[glass.name, glass.code, wished ? 'on your wish list' : null, owned ? 'you have it' : null].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.tile, { width: `${100 / columns}%`, opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={[styles.tileInner, { backgroundColor: c.surface, borderColor: c.border }]}>
        <View>
          <Swatch fill={swatchOf(glass)} style={styles.tileSwatch} />
          {wished && (
            <View style={[styles.heart, { backgroundColor: c.surface }]}>
              <Ionicons name="heart" size={18} color={c.danger} />
            </View>
          )}
        </View>
        <View style={styles.tileText}>
          <Text style={[styles.tileName, { color: c.text }]} numberOfLines={2}>
            {glass.name}
          </Text>
          <Text style={[styles.tileCode, { color: c.muted }]} numberOfLines={1}>
            {glass.code}
          </Text>
          {owned && <Text style={[styles.have, { color: c.coe90 }]}>You have it</Text>}
        </View>
      </View>
    </Pressable>
  );
}

function GlassSheet({
  glass,
  wished,
  owned,
  onHeart,
  onAdd,
  onClose,
}: {
  glass: CatalogGlass | null;
  wished: boolean;
  owned: boolean;
  onHeart: () => void;
  onAdd: () => void;
  onClose: () => void;
}) {
  const c = useColors();
  return (
    <Modal visible={glass !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      {glass && (
        <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Column style={styles.sheetBody}>
            <View style={styles.sheetTop}>
              <Swatch fill={swatchOf(glass)} style={[styles.sheetSwatch, { borderColor: c.border }]} />
              <View style={styles.flex}>
                <Text style={[styles.sheetName, { color: c.text }]}>{glass.name}</Text>
                <Text style={[styles.body, { color: c.muted }]}>
                  {glass.maker} {glass.code} · COE {glass.coe}
                </Text>
                {owned && <Text style={[styles.have, { color: c.coe90 }]}>You have this in your inventory</Text>}
              </View>
            </View>
            <Button label={wished ? 'On your wish list ♥' : 'Add to wish list ♡'} variant={wished ? 'secondary' : 'primary'} onPress={onHeart} accessibilityHint={wished ? 'Takes it off the wish list' : undefined} />
            <Button label="I have this, add to inventory" variant="secondary" onPress={onAdd} />
            <Button label="Close" variant="secondary" onPress={onClose} />
          </Column>
        </SafeAreaView>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingHorizontal: space.md - space.xs, paddingBottom: space.xl, flexGrow: 1 },
  gridRow: { width: '100%', maxWidth: 1100, alignSelf: 'center' },
  header: { gap: space.md, paddingHorizontal: space.xs, paddingTop: space.md, paddingBottom: space.sm },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1, borderRadius: 12, paddingHorizontal: space.md, minHeight: tapTarget },
  searchInput: { flex: 1, fontSize: type.body, minHeight: tapTarget },
  chips: { gap: space.sm, paddingRight: space.md },
  hint: { fontSize: type.small },
  tile: { padding: space.xs },
  tileInner: { borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  tileSwatch: { width: '100%', aspectRatio: 1 },
  heart: { position: 'absolute', top: 6, right: 6, borderRadius: 14, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  tileText: { padding: space.xs, gap: 2 },
  tileName: { fontSize: type.small, fontWeight: '700' },
  tileCode: { fontSize: 12 },
  have: { fontSize: 12, fontWeight: '800' },
  empty: { paddingTop: space.lg, paddingHorizontal: space.sm },
  body: { fontSize: type.body },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { borderTopWidth: 1, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  sheetBody: { padding: space.md, gap: space.md },
  sheetTop: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  sheetSwatch: { width: 80, height: 80, borderRadius: 12, borderWidth: 1 },
  sheetName: { fontSize: type.heading, fontWeight: '700' },
});
