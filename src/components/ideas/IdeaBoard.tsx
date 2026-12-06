import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Button, Chip, Column } from '@/components/ui';
import { listIdeas, type IdeaListItem } from '@/db/ideasRepo';
import { onDataChanged } from '@/lib/dataChanged';
import { photoUri } from '@/lib/photoUri';
import { space, tapTarget, type, useColors } from '@/theme/theme';

type Show = 'all' | 'patterns' | 'ideas';

/** Patterns she can follow and pictures that gave her an idea, as cards. */
export function IdeaBoard({ header }: { header: React.ReactElement }) {
  const db = useSQLiteContext();
  const c = useColors();
  const { width } = useWindowDimensions();
  const columns = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const [show, setShow] = useState<Show>('all');
  const [items, setItems] = useState<IdeaListItem[] | null>(null);

  const load = useCallback(async () => setItems(await listIdeas(db, show)), [db, show]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => onDataChanged(() => void load()), [load]);

  return (
    <FlatList
      key={columns}
      data={items ?? []}
      numColumns={columns}
      keyExtractor={(i) => i.id}
      contentContainerStyle={styles.list}
      columnWrapperStyle={styles.gridRow}
      ListHeaderComponent={
        <View style={styles.headerBlock}>
          {header}
          <Column style={styles.top}>
            <Pressable
              onPress={() => router.push('/make')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.makeCard, { backgroundColor: c.accentSoft, borderColor: c.border, opacity: pressed ? 0.8 : 1 }]}
            >
              <Ionicons name="sparkles-outline" size={28} color={c.accent} />
              <View style={styles.makeText}>
                <Text style={[styles.makeTitle, { color: c.text }]}>What can I make with what I have?</Text>
                <Text style={[styles.makeSub, { color: c.muted }]}>Small projects that use up your scrap glass</Text>
              </View>
              <Ionicons name="chevron-forward" size={22} color={c.muted} />
            </Pressable>
            <View style={styles.actions}>
              <Button label="+ New idea" onPress={() => router.push('/ideas/new')} style={styles.flexButton} />
              <Button label="+ New pattern" variant="secondary" onPress={() => router.push('/ideas/new?pattern=1')} style={styles.flexButton} />
            </View>
            {items !== null && (items.length > 0 || show !== 'all') && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                <Chip label="All" selected={show === 'all'} onPress={() => setShow('all')} />
                <Chip label="Patterns" selected={show === 'patterns'} onPress={() => setShow('patterns')} />
                <Chip label="Ideas" selected={show === 'ideas'} onPress={() => setShow('ideas')} />
              </ScrollView>
            )}
          </Column>
        </View>
      }
      renderItem={({ item }) => <IdeaCard idea={item} columns={columns} />}
      ListEmptyComponent={
        items === null ? undefined : (
          <Column style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: c.text }]}>{show === 'all' ? 'No ideas saved yet' : 'Nothing here yet'}</Text>
            <Text style={[styles.body, { color: c.muted }]}>
              Snap a photo of a pattern book page, a piece you saw at a show, or anything that gives you an idea. When you&apos;re ready, start a project from it with one tap.
            </Text>
          </Column>
        )
      }
    />
  );
}

function IdeaCard({ idea, columns }: { idea: IdeaListItem; columns: number }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/ideas/[id]', params: { id: idea.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${idea.title}, ${idea.is_pattern ? 'pattern' : 'idea'}${idea.made_count > 0 ? `, made ${idea.made_count}` : ''}`}
      style={({ pressed }) => [styles.card, { flexBasis: `${100 / columns}%`, opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={[styles.cardInner, { backgroundColor: c.surface, borderColor: c.border }]}>
        {idea.photo_uri ? (
          <Image source={{ uri: photoUri(idea.photo_uri) }} style={styles.cardPhoto} contentFit="cover" />
        ) : (
          <View style={[styles.cardPhoto, styles.noPhoto, { backgroundColor: c.accentSoft }]}>
            <Ionicons name={idea.is_pattern ? 'document-text-outline' : 'bulb-outline'} size={36} color={c.accent} />
          </View>
        )}
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: c.text }]} numberOfLines={2}>
            {idea.title}
          </Text>
          <Text style={[styles.cardSub, { color: c.muted }]} numberOfLines={1}>
            {idea.is_pattern ? 'Pattern' : 'Idea'}
            {idea.made_count > 0 ? ` · made ${idea.made_count}` : ''}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.md - space.xs, paddingBottom: space.xl, flexGrow: 1 },
  headerBlock: { marginHorizontal: -(space.md - space.xs) },
  top: { paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.sm, gap: space.md },
  gridRow: { width: '100%', maxWidth: 1100, alignSelf: 'center' },
  makeCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: 1, borderRadius: 12, padding: space.md, minHeight: tapTarget },
  makeText: { flex: 1, gap: 2 },
  makeTitle: { fontSize: type.body, fontWeight: '700' },
  makeSub: { fontSize: type.label },
  actions: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  flexButton: { flexGrow: 1 },
  chips: { gap: space.sm, paddingRight: space.md },
  card: { padding: space.xs },
  cardInner: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  cardPhoto: { width: '100%', aspectRatio: 1 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  cardText: { padding: space.sm, gap: 2 },
  cardTitle: { fontSize: type.label, fontWeight: '700' },
  cardSub: { fontSize: type.small },
  empty: { gap: space.md, paddingTop: space.lg, paddingHorizontal: space.sm },
  emptyTitle: { fontSize: type.heading, fontWeight: '700' },
  body: { fontSize: type.body, lineHeight: type.body * 1.4 },
});
