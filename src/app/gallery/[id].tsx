import { Image } from 'expo-image';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PhotoViewer } from '@/components/photos/PhotoViewer';
import { Button, Chip, ChipRow, Column, Field, Label } from '@/components/ui';
import { piecePhotos } from '@/db/galleryRepo';
import { addProjectPhoto, getProject, setFinishedOn, setGivenTo } from '@/db/projectsRepo';
import type { Project } from '@/db/types';
import { localToday } from '@/domain/firing';
import { shareMessage } from '@/domain/gallery';
import { dataChanged } from '@/lib/dataChanged';
import { logError } from '@/lib/errorLog';
import { addPhoto, photoProblem, type PhotoSource } from '@/lib/photos';
import { photoUri } from '@/lib/photoUri';
import { canSharePhotos, sharePhoto } from '@/lib/sharePhoto';
import { space, type, useColors } from '@/theme/theme';

/** One finished piece: its photos to swipe through, who it went to, and a button to send it to family. */
export default function GalleryPieceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const c = useColors();
  const [project, setProject] = useState<Project | null | undefined>(undefined);
  const [photos, setPhotos] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [width, setWidth] = useState(0);
  const [givenTo, setGivenToText] = useState('');
  const [viewing, setViewing] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [p, ph] = await Promise.all([getProject(db, id), piecePhotos(db, id)]);
    setProject(p);
    setPhotos(ph);
    setGivenToText(p?.given_to ?? '');
  }, [db, id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (project === undefined) return null;
  if (project === null) {
    return (
      <Column style={styles.pad}>
        <Text style={[styles.body, { color: c.text }]}>This piece isn&apos;t here any more.</Text>
        <Button label="Back to the gallery" variant="secondary" onPress={() => router.back()} />
      </Column>
    );
  }

  const thisYear = Number(localToday().slice(0, 4));
  const finishedYear = project.finished_on ? Number(project.finished_on.slice(0, 4)) : null;
  const years = [0, 1, 2, 3, 4, 5].map((n) => thisYear - n);
  if (finishedYear && !years.includes(finishedYear)) years.push(finishedYear);

  const pickYear = async (year: number) => {
    const monthDay = project.finished_on?.slice(5) ?? localToday().slice(5);
    // 29 February only exists in some years.
    const day = monthDay === '02-29' ? '02-28' : monthDay;
    await setFinishedOn(db, project.id, `${year}-${day}`);
    dataChanged();
    await load();
  };

  const saveGivenTo = async () => {
    if (givenTo.trim() === (project.given_to ?? '')) return;
    await setGivenTo(db, project.id, givenTo);
    dataChanged();
    await load();
  };

  const add = async (source: PhotoSource) => {
    setProblem(null);
    const r = await addPhoto(source);
    if (r.status === 'saved') {
      await addProjectPhoto(db, project.id, r.uri);
      dataChanged();
      await load();
      setPage(0);
    } else setProblem(photoProblem(r));
  };

  const share = async () => {
    const photo = photos[page] ?? photos[0];
    if (!photo) return;
    setProblem(null);
    try {
      await sharePhoto(photo, shareMessage(project.name, givenTo.trim() || null));
    } catch (e) {
      // Closing the share sheet without sending isn't a problem.
      if (e instanceof Error && e.name === 'AbortError') return;
      logError(e, 'share photo');
      setProblem("That photo couldn't be shared. Try again, or open it and take a screenshot.");
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: project.name }} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Column style={styles.pad}>
          {photos.length > 0 ? (
            <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
              {width > 0 && (
                <ScrollView
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
                  onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
                  scrollEventThrottle={64}
                >
                  {photos.map((uri, i) => (
                    <Pressable
                      key={`${uri}-${i}`}
                      onPress={() => setViewing(uri)}
                      accessibilityRole="imagebutton"
                      accessibilityLabel={`Photo ${i + 1} of ${photos.length}. Tap to see it bigger.`}
                      style={{ width }}
                    >
                      <Image source={{ uri: photoUri(uri) }} style={[styles.photo, { borderColor: c.border }]} contentFit="cover" />
                    </Pressable>
                  ))}
                </ScrollView>
              )}
              {photos.length > 1 && (
                <View style={styles.dots} accessibilityLabel={`Photo ${page + 1} of ${photos.length}`}>
                  {photos.map((_, i) => (
                    <View key={i} style={[styles.dot, { backgroundColor: i === page ? c.accent : c.border }]} />
                  ))}
                </View>
              )}
            </View>
          ) : (
            <View style={[styles.noPhoto, { backgroundColor: c.accentSoft, borderColor: c.border }]}>
              <Text style={[styles.body, { color: c.text }]}>Add a photo of the finished piece.</Text>
            </View>
          )}

          <View style={styles.row}>
            {canSharePhotos && photos.length > 0 && <Button label="Send to family" onPress={share} style={styles.flexButton} accessibilityHint="Opens the share sheet with this photo" />}
            <Button label="Take photo" variant="secondary" onPress={() => add('camera')} style={styles.flexButton} />
            <Button label="Choose photo" variant="secondary" onPress={() => add('library')} style={styles.flexButton} />
          </View>
          {problem && <Text style={[styles.small, { color: c.danger }]}>{problem}</Text>}

          <Field
            label="Given to"
            hint="Who has it now, if you gave it away or sold it."
            value={givenTo}
            onChangeText={setGivenToText}
            onBlur={saveGivenTo}
            onSubmitEditing={saveGivenTo}
            returnKeyType="done"
            placeholder="For example, Sarah"
            autoCapitalize="words"
          />

          <View>
            <Label hint="So it shows under the right year.">Year finished</Label>
            <ChipRow>
              {years.map((y) => (
                <Chip key={y} label={String(y)} selected={finishedYear === y} onPress={() => pickYear(y)} />
              ))}
            </ChipRow>
          </View>

          <Button label="Open the project" variant="secondary" onPress={() => router.push({ pathname: '/projects/[id]', params: { id: project.id } })} />
        </Column>
      </ScrollView>
      <PhotoViewer uri={viewing} caption={project.name} onClose={() => setViewing(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: space.xl },
  pad: { padding: space.md, gap: space.lg },
  photo: { width: '100%', aspectRatio: 1, borderRadius: 12, borderWidth: 1 },
  noPhoto: { aspectRatio: 1.5, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', padding: space.md },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  flexButton: { flexGrow: 1 },
  body: { fontSize: type.body, lineHeight: type.body * 1.4 },
  small: { fontSize: type.small, fontWeight: '600' },
});
