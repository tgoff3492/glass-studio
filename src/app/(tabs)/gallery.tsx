import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Column } from '@/components/ui';
import { listGallery, type GalleryPiece } from '@/db/galleryRepo';
import { byYear } from '@/domain/gallery';
import { onDataChanged } from '@/lib/dataChanged';
import { photoUri } from '@/lib/photoUri';
import { space, type, useColors } from '@/theme/theme';

/** Everything she has finished, by year, with its best photo. */
export default function GalleryScreen() {
  const db = useSQLiteContext();
  const c = useColors();
  const { width } = useWindowDimensions();
  const columns = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const [pieces, setPieces] = useState<GalleryPiece[] | null>(null);

  const load = useCallback(async () => setPieces(await listGallery(db)), [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => onDataChanged(() => void load()), [load]);

  const addPiece = () => router.push('/projects/new?finished=1');
  const groups = byYear(pieces ?? []);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Column style={styles.top}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
              Gallery
            </Text>
            <Button label="+ Add a piece" variant="secondary" onPress={addPiece} style={styles.addButton} accessibilityHint="Add something you finished before you had the app" />
          </View>
        </Column>

        {pieces !== null && pieces.length === 0 && (
          <Column style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: c.text }]}>Your finished pieces will show here</Text>
            <Text style={[styles.body, { color: c.muted }]}>
              When you mark a project done, it moves into the gallery with its best photo. You can also add pieces you made before, and note who you gave them to.
            </Text>
            <Button label="Add a piece you've finished" onPress={addPiece} />
          </Column>
        )}

        {groups.map((g) => (
          <View key={g.year} style={styles.group}>
            <Column style={styles.yearRow}>
              <Text style={[styles.year, { color: c.text }]} accessibilityRole="header">
                {g.year}
              </Text>
              <Text style={[styles.count, { color: c.muted }]}>
                {g.pieces.length} {g.pieces.length === 1 ? 'piece' : 'pieces'}
              </Text>
            </Column>
            <View style={[styles.grid, styles.wide]}>
              {g.pieces.map((p) => (
                <PieceCard key={p.id} piece={p} columns={columns} />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function PieceCard({ piece, columns }: { piece: GalleryPiece; columns: number }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/gallery/[id]', params: { id: piece.id } })}
      accessibilityRole="button"
      accessibilityLabel={[piece.name, piece.given_to ? `given to ${piece.given_to}` : null].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.card, { width: `${100 / columns}%`, opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={[styles.cardInner, { backgroundColor: c.surface, borderColor: c.border }]}>
        {piece.cover_uri ? (
          <Image source={{ uri: photoUri(piece.cover_uri) }} style={styles.photo} contentFit="cover" />
        ) : (
          <View style={[styles.photo, styles.noPhoto, { backgroundColor: c.accentSoft }]}>
            <Ionicons name="camera-outline" size={32} color={c.accent} />
            <Text style={[styles.small, { color: c.accent }]}>Add a photo</Text>
          </View>
        )}
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: c.text }]} numberOfLines={2}>
            {piece.name}
          </Text>
          {piece.given_to && (
            <View style={styles.given}>
              <Ionicons name="gift-outline" size={14} color={c.muted} />
              <Text style={[styles.small, { color: c.muted }]} numberOfLines={1}>
                {piece.given_to}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { paddingBottom: space.xl, flexGrow: 1 },
  top: { paddingHorizontal: space.md, paddingTop: space.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  title: { fontSize: type.title, fontWeight: '700' },
  addButton: { minHeight: 48, paddingHorizontal: space.md },
  group: { paddingTop: space.lg },
  yearRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, paddingHorizontal: space.md, paddingBottom: space.sm },
  year: { fontSize: type.heading, fontWeight: '800' },
  count: { fontSize: type.label },
  wide: { width: '100%', maxWidth: 1100, alignSelf: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: space.md - space.xs },
  card: { padding: space.xs },
  cardInner: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  photo: { width: '100%', aspectRatio: 1 },
  noPhoto: { alignItems: 'center', justifyContent: 'center', gap: space.xs },
  cardText: { padding: space.sm, gap: 2 },
  cardTitle: { fontSize: type.label, fontWeight: '700' },
  given: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  small: { fontSize: type.small, fontWeight: '600' },
  empty: { gap: space.md, paddingTop: space.xl, paddingHorizontal: space.md },
  emptyTitle: { fontSize: type.heading, fontWeight: '700' },
  body: { fontSize: type.body, lineHeight: type.body * 1.4 },
});
