import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DayStepper } from '@/components/firing/FiringBits';
import { PhotoSlot } from '@/components/glass/PhotoSlot';
import { Button, Chip, ChipRow, Column, Field, Label } from '@/components/ui';
import { createFiringNote, deleteFiringNote, getFiringNote, updateFiringNote, whatWorked, type WhatWorked } from '@/db/firingRepo';
import { getProject } from '@/db/projectsRepo';
import { FIRING_PROCESSES, FIRING_RESULTS, emptyFiringInput, firingFields, localToday, type FiringInput } from '@/domain/firing';
import { dataChanged } from '@/lib/dataChanged';
import { deletePhoto } from '@/lib/photos';
import { space, tapTarget, type, useColors } from '@/theme/theme';

/** Add or change one firing of a piece: what went in, what she set, how it came out. */
export default function FiringScreen() {
  const db = useSQLiteContext();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id, note } = useLocalSearchParams<{ id: string; note?: string }>();
  const [start, setStart] = useState<FiringInput | null>(null);
  const [input, setInput] = useState<FiringInput | null>(null);
  const [projectName, setProjectName] = useState('');
  const [worked, setWorked] = useState<WhatWorked[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    (async () => {
      const [project, existing] = await Promise.all([getProject(db, id), note ? getFiringNote(db, note) : null]);
      setProjectName(project?.name ?? '');
      const first: FiringInput = existing
        ? {
            fired_on: existing.fired_on,
            process: existing.process,
            settings: existing.settings ?? '',
            result: existing.result,
            result_notes: existing.result_notes ?? '',
            before_photo_uri: existing.before_photo_uri,
            after_photo_uri: existing.after_photo_uri,
          }
        : emptyFiringInput(localToday());
      setStart(first);
      setInput(first);
    })();
  }, [db, id, note]);

  const process = input?.process;
  useEffect(() => {
    if (process) whatWorked(db, process).then(setWorked).catch(() => setWorked([]));
  }, [db, process]);

  if (!input || !start) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={c.accent} />
      </View>
    );
  }

  const set = <K extends keyof FiringInput>(key: K, value: FiringInput[K]) => setInput((prev) => (prev ? { ...prev, [key]: value } : prev));
  const photos = (f: FiringInput) => [f.before_photo_uri, f.after_photo_uri].filter((u): u is string => Boolean(u));

  const save = async () => {
    setSaving(true);
    try {
      const fields = firingFields(input);
      if (note) await updateFiringNote(db, note, fields);
      else await createFiringNote(db, id, fields);
      // Photos she replaced are no longer needed.
      const kept = new Set(photos(input));
      photos(start).filter((u) => !kept.has(u)).forEach(deletePhoto);
      dataChanged();
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    // Photos taken here but not saved.
    const before = new Set(photos(start));
    photos(input).filter((u) => !before.has(u)).forEach(deletePhoto);
    router.back();
  };

  const remove = async () => {
    if (!note) return;
    const files = await deleteFiringNote(db, note);
    [...files, ...photos(input)].filter((u, i, all) => all.indexOf(u) === i).forEach(deletePhoto);
    dataChanged();
    router.back();
  };

  const loved = (w: WhatWorked) => input.settings.trim().toLowerCase() === w.settings.trim().toLowerCase();

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: note ? 'Firing notes' : 'Add a firing' }} />
      <ScrollView
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[styles.content, { paddingBottom: space.xl + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <Column style={styles.form}>
          {projectName !== '' && <Text style={[styles.for, { color: c.muted }]}>{`For ${projectName}`}</Text>}

          <View>
            <Label>Fired on</Label>
            <DayStepper day={input.fired_on} onChange={(d) => set('fired_on', d)} label="Fired on" />
          </View>

          <View>
            <Label>What kind of firing?</Label>
            <ChipRow>
              {FIRING_PROCESSES.map((p) => (
                <Chip key={p.value} label={p.label} selected={input.process === p.value} onPress={() => set('process', p.value)} />
              ))}
            </ChipRow>
          </View>

          <PhotoSlot
            label="Before"
            hint="How it looked going into the kiln."
            uri={input.before_photo_uri}
            onChange={(uri) => {
              if (input.before_photo_uri && input.before_photo_uri !== start.before_photo_uri) deletePhoto(input.before_photo_uri);
              set('before_photo_uri', uri);
            }}
          />

          <View style={styles.group}>
            <Field
              label="What I set"
              hint="The program on your kiln, the top temperature and hold, or anything you changed."
              placeholder="Like: Program 3, 1465°F, 10 minute hold"
              value={input.settings}
              onChangeText={(t) => set('settings', t)}
              multiline
            />
            {worked.length > 0 && (
              <View style={[styles.worked, { backgroundColor: c.accentSoft, borderColor: c.border }]}>
                <Text style={[styles.workedTitle, { color: c.text }]}>Use what worked before</Text>
                {worked.map((w) => (
                  <Pressable
                    key={`${w.fired_on}${w.settings}`}
                    onPress={() => set('settings', w.settings)}
                    accessibilityRole="button"
                    accessibilityLabel={`Use the settings from ${w.project_name}: ${w.settings}`}
                    style={({ pressed }) => [styles.workedRow, { backgroundColor: c.surface, borderColor: loved(w) ? c.accent : c.border, opacity: pressed ? 0.7 : 1 }]}
                  >
                    <Ionicons name={loved(w) ? 'checkmark-circle' : 'heart'} size={20} color={loved(w) ? c.accent : c.danger} />
                    <View style={styles.flex}>
                      <Text style={[styles.workedText, { color: c.text }]} numberOfLines={3}>
                        {w.settings}
                      </Text>
                      <Text style={[styles.workedFrom, { color: c.muted }]}>{`From ${w.project_name}`}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <PhotoSlot
            label="After"
            hint="How it came out. This photo goes in the gallery."
            uri={input.after_photo_uri}
            onChange={(uri) => {
              if (input.after_photo_uri && input.after_photo_uri !== start.after_photo_uri) deletePhoto(input.after_photo_uri);
              set('after_photo_uri', uri);
            }}
          />

          <View>
            <Label hint="Loved ones are offered next time you fire the same way.">How did it turn out?</Label>
            <View style={styles.results}>
              {FIRING_RESULTS.map((r) => {
                const selected = input.result === r.value;
                return (
                  <Pressable
                    key={r.value}
                    onPress={() => set('result', selected ? null : r.value)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [
                      styles.result,
                      { backgroundColor: selected ? c.fill : c.surface, borderColor: selected ? c.accent : c.border, opacity: pressed ? 0.8 : 1 },
                    ]}
                  >
                    <Ionicons name={r.icon} size={26} color={selected ? c.onFill : r.value === 'loved' ? c.danger : c.accent} />
                    <Text style={[styles.resultText, { color: selected ? c.onFill : c.text }]}>{r.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Field
            label="Notes on how it came out"
            placeholder="Like: edges rounded nicely; the red went brownish"
            value={input.result_notes}
            onChangeText={(t) => set('result_notes', t)}
            multiline
          />

          <View style={styles.actions}>
            <Button label={saving ? 'Saving…' : 'Save'} onPress={save} disabled={saving} />
            <Button label="Cancel" variant="secondary" onPress={cancel} disabled={saving} />
          </View>

          {note &&
            (confirmDelete ? (
              <View style={[styles.confirm, { backgroundColor: c.surface, borderColor: c.danger }]}>
                <Text style={[styles.body, { color: c.text }]}>Delete these firing notes and their photos?</Text>
                <Button label="Delete" variant="danger" onPress={remove} />
                <Button label="Keep them" variant="secondary" onPress={() => setConfirmDelete(false)} />
              </View>
            ) : (
              <Pressable onPress={() => setConfirmDelete(true)} accessibilityRole="button" style={styles.deleteLink}>
                <Text style={[styles.deleteText, { color: c.danger }]}>Delete these notes</Text>
              </Pressable>
            ))}
        </Column>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: space.md },
  form: { gap: space.lg },
  group: { gap: space.sm },
  for: { fontSize: type.label, fontWeight: '700' },
  body: { fontSize: type.body, lineHeight: type.body * 1.4 },
  worked: { borderWidth: 1, borderRadius: 12, padding: space.sm, gap: space.sm },
  workedTitle: { fontSize: type.label, fontWeight: '800' },
  workedRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1, borderRadius: 10, padding: space.sm, minHeight: tapTarget },
  workedText: { fontSize: type.label, fontWeight: '600' },
  workedFrom: { fontSize: type.small },
  results: { gap: space.sm },
  result: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: tapTarget, borderWidth: 1, borderRadius: 12, paddingHorizontal: space.md },
  resultText: { fontSize: type.body, fontWeight: '700' },
  actions: { gap: space.sm },
  confirm: { borderWidth: 1, borderRadius: 12, padding: space.md, gap: space.sm },
  deleteLink: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md },
  deleteText: { fontSize: type.label, fontWeight: '700' },
});
