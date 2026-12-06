import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FiringRow } from '@/components/firing/FiringBits';
import { Chip, Column } from '@/components/ui';
import { listKilnNotes, type KilnNote } from '@/db/firingRepo';
import type { FiringResult } from '@/db/types';
import { FIRING_PROCESSES, FIRING_RESULTS } from '@/domain/firing';
import { onDataChanged } from '@/lib/dataChanged';
import { space, type, useColors } from '@/theme/theme';

/** Every firing she has noted, so she can look back at what worked. */
export function KilnNotes({ header }: { header: React.ReactElement }) {
  const db = useSQLiteContext();
  const c = useColors();
  const [process, setProcess] = useState<string | null>(null);
  const [result, setResult] = useState<FiringResult | null>(null);
  const [items, setItems] = useState<KilnNote[] | null>(null);
  const filtered = Boolean(process || result);

  const load = useCallback(async () => setItems(await listKilnNotes(db, { process, result })), [db, process, result]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => onDataChanged(() => void load()), [load]);

  return (
    <FlatList
      data={items ?? []}
      keyExtractor={(n) => n.id}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <View>
          {header}
          {items !== null && (items.length > 0 || filtered) && (
            <Column style={styles.filters}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {FIRING_RESULTS.map((r) => (
                  <Chip key={r.value} label={r.label} selected={result === r.value} onPress={() => setResult(result === r.value ? null : r.value)} />
                ))}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {FIRING_PROCESSES.map((p) => (
                  <Chip key={p.value} label={p.label} selected={process === p.value} onPress={() => setProcess(process === p.value ? null : p.value)} />
                ))}
              </ScrollView>
            </Column>
          )}
        </View>
      }
      ItemSeparatorComponent={() => (
        <Column>
          <View style={[styles.sep, { backgroundColor: c.border }]} />
        </Column>
      )}
      renderItem={({ item }) => (
        <Column style={styles.row}>
          <FiringRow
            note={item}
            title={item.project_name}
            onPress={() => router.push({ pathname: '/projects/[id]/firing', params: { id: item.project_id, note: item.id } })}
          />
        </Column>
      )}
      ListEmptyComponent={
        items === null ? undefined : (
          <Column style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: c.text }]}>{filtered ? 'No firings match' : 'No firing notes yet'}</Text>
            <Text style={[styles.body, { color: c.muted }]}>
              {filtered
                ? 'Tap a highlighted choice above to see them all again.'
                : 'Open a project and tap "Add a firing" after each trip to the kiln. Note what you set and how it came out, and next time you can repeat the ones you loved.'}
            </Text>
          </Column>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: space.xl, flexGrow: 1 },
  filters: { gap: space.sm, paddingHorizontal: space.md, paddingBottom: space.sm },
  chips: { gap: space.sm, paddingRight: space.md },
  row: { paddingHorizontal: space.md },
  sep: { height: StyleSheet.hairlineWidth, marginHorizontal: space.md },
  empty: { gap: space.md, paddingTop: space.lg, paddingHorizontal: space.md },
  emptyTitle: { fontSize: type.heading, fontWeight: '700' },
  body: { fontSize: type.body, lineHeight: type.body * 1.4 },
});
