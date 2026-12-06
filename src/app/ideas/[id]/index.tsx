import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PhotoViewer } from '@/components/photos/PhotoViewer';
import { StatusPill } from '@/components/projects/ProjectBits';
import { Button, Column, Section } from '@/components/ui';
import { deleteIdea, getIdea, projectsFromIdea, startProjectFromIdea } from '@/db/ideasRepo';
import type { Idea, ProjectKind, ProjectStatus } from '@/db/types';
import { dataChanged } from '@/lib/dataChanged';
import { copyPhoto, deletePhoto } from '@/lib/photos';
import { photoUri } from '@/lib/photoUri';
import { space, tapTarget, type, useColors } from '@/theme/theme';

type Made = { id: string; name: string; kind: ProjectKind; status: ProjectStatus };

export default function IdeaScreen() {
  const db = useSQLiteContext();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [idea, setIdea] = useState<Idea | null | undefined>(undefined);
  const [made, setMade] = useState<Made[]>([]);
  const [viewing, setViewing] = useState(false);
  const [choosingKind, setChoosingKind] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [i, m] = await Promise.all([getIdea(db, id), projectsFromIdea(db, id)]);
    setIdea(i);
    setMade(m);
  }, [db, id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (idea === undefined) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={c.accent} />
      </View>
    );
  }
  if (idea === null) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <Stack.Screen options={{ title: 'Not found' }} />
        <Text style={[styles.body, { color: c.muted }]}>{"This idea isn't here anymore."}</Text>
        <Button label="Back" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const start = async (kind: ProjectKind) => {
    if (busy) return;
    setBusy(true);
    try {
      const copy = idea.photo_uri ? await copyPhoto(idea.photo_uri) : null;
      const projectId = await startProjectFromIdea(db, idea, kind, copy);
      dataChanged();
      setChoosingKind(false);
      router.push({ pathname: '/projects/[id]', params: { id: projectId } });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const photo = await deleteIdea(db, idea.id);
    if (photo) deletePhoto(photo);
    dataChanged();
    router.back();
  };

  const word = idea.is_pattern ? 'pattern' : 'idea';

  return (
    <>
      <Stack.Screen
        options={{
          title: idea.is_pattern ? 'Pattern' : 'Idea',
          headerRight: () => (
            <Pressable
              onPress={() => router.push({ pathname: '/ideas/[id]/edit', params: { id: idea.id } })}
              accessibilityRole="button"
              hitSlop={12}
              style={styles.headerButton}
            >
              <Text style={[styles.headerButtonText, { color: c.accent }]}>Edit</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={[styles.content, { paddingBottom: space.xl + insets.bottom }]}>
        <Column style={styles.stack}>
          {idea.photo_uri ? (
            <Pressable onPress={() => setViewing(true)} accessibilityRole="imagebutton" accessibilityLabel={`${idea.title}. Tap to see it full screen.`}>
              <Image source={{ uri: photoUri(idea.photo_uri) }} style={[styles.photo, { borderColor: c.border }]} contentFit="contain" />
              <Text style={[styles.small, { color: c.muted }]}>Tap the photo to see it bigger.</Text>
            </Pressable>
          ) : (
            <View style={[styles.photo, styles.noPhoto, { borderColor: c.border, backgroundColor: c.accentSoft }]}>
              <Ionicons name="bulb-outline" size={48} color={c.accent} />
            </View>
          )}

          <View style={styles.titleBlock}>
            <Text style={[styles.title, { color: c.text }]}>{idea.title}</Text>
            <Text style={[styles.tag, { color: c.accent }]}>{idea.is_pattern ? 'Pattern' : 'Idea'}</Text>
            {idea.source && <Text style={[styles.body, { color: c.muted }]}>{`From: ${idea.source}`}</Text>}
          </View>

          {idea.notes && (
            <Section title="Notes">
              <Text style={[styles.body, { color: c.text }]}>{idea.notes}</Text>
            </Section>
          )}

          {choosingKind ? (
            <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Text style={[styles.body, { color: c.text }]}>What kind of piece will it be?</Text>
              <Button label="Stained glass" onPress={() => start('stained')} disabled={busy} />
              <Button label="Fused glass" onPress={() => start('fused')} disabled={busy} />
              <Button label="Not yet" variant="secondary" onPress={() => setChoosingKind(false)} disabled={busy} />
            </View>
          ) : (
            <Button
              label={made.length > 0 ? 'Make another from this' : 'Start a project from this'}
              onPress={() => setChoosingKind(true)}
              accessibilityHint={`Starts a project with this ${word}'s name, notes and photo`}
            />
          )}

          {made.length > 0 && (
            <Section title={`Made from this ${word}`}>
              {made.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => router.push({ pathname: '/projects/[id]', params: { id: p.id } })}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <Text style={[styles.rowTitle, { color: c.text }]} numberOfLines={2}>
                    {p.name}
                  </Text>
                  <StatusPill kind={p.kind} status={p.status} />
                  <Ionicons name="chevron-forward" size={22} color={c.muted} />
                </Pressable>
              ))}
            </Section>
          )}

          {confirmDelete ? (
            <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.danger }]}>
              <Text style={[styles.body, { color: c.text }]}>
                {made.length > 0 ? `Delete this ${word}? Projects made from it keep their own copy of the photo.` : `Delete this ${word}?`}
              </Text>
              <Button label="Delete" variant="danger" onPress={remove} />
              <Button label="Keep it" variant="secondary" onPress={() => setConfirmDelete(false)} />
            </View>
          ) : (
            <Pressable onPress={() => setConfirmDelete(true)} accessibilityRole="button" style={styles.deleteLink}>
              <Text style={[styles.deleteText, { color: c.danger }]}>{`Delete this ${word}`}</Text>
            </Pressable>
          )}
        </Column>
      </ScrollView>
      <PhotoViewer uri={viewing ? idea.photo_uri : null} caption={idea.title} onClose={() => setViewing(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.lg },
  content: { padding: space.md },
  stack: { gap: space.lg },
  photo: { width: '100%', aspectRatio: 1, maxHeight: 480, borderRadius: 12, borderWidth: 1 },
  noPhoto: { aspectRatio: 2, alignItems: 'center', justifyContent: 'center' },
  titleBlock: { gap: space.xs },
  title: { fontSize: type.title, fontWeight: '700' },
  tag: { fontSize: type.label, fontWeight: '800' },
  body: { fontSize: type.body, lineHeight: type.body * 1.4 },
  small: { fontSize: type.small, textAlign: 'center', marginTop: space.xs },
  card: { borderWidth: 1, borderRadius: 12, padding: space.md, gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: tapTarget },
  rowTitle: { flex: 1, fontSize: type.body, fontWeight: '700' },
  headerButton: { paddingHorizontal: space.sm, minHeight: 44, justifyContent: 'center' },
  headerButtonText: { fontSize: type.body, fontWeight: '700' },
  deleteLink: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md },
  deleteText: { fontSize: type.label, fontWeight: '700' },
});
