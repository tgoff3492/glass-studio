import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PhotoSlot } from '@/components/glass/PhotoSlot';
import { Button, Chip, ChipRow, Column, Field, Label } from '@/components/ui';
import { localToday } from '@/domain/firing';
import { validateIdeaInput, type IdeaFields, type IdeaInput } from '@/domain/ideas';
import { deletePhoto } from '@/lib/photos';
import { space, type, useColors } from '@/theme/theme';

type Props = {
  initial: IdeaInput;
  submitLabel: string;
  onSubmit: (fields: IdeaFields) => Promise<void>;
  onCancel: () => void;
};

export function IdeaForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [input, setInput] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof IdeaInput>(k: K, v: IdeaInput[K]) => {
    setInput((prev) => ({ ...prev, [k]: v }));
    setError(null);
  };

  const save = async () => {
    const r = validateIdeaInput(input, localToday());
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setSaving(true);
    try {
      // A photo she replaced while editing goes once the change is saved.
      if (initial.photo_uri && initial.photo_uri !== input.photo_uri) deletePhoto(initial.photo_uri);
      await onSubmit(r.value);
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    if (input.photo_uri && input.photo_uri !== initial.photo_uri) deletePhoto(input.photo_uri);
    onCancel();
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[styles.content, { paddingBottom: space.xl + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <Column style={styles.form}>
          <PhotoSlot
            label="Photo"
            hint="Take a picture of a pattern, a piece you saw, or a screenshot from your photos."
            uri={input.photo_uri}
            onChange={(uri) => {
              if (input.photo_uri && input.photo_uri !== initial.photo_uri) deletePhoto(input.photo_uri);
              set('photo_uri', uri);
            }}
          />
          <View>
            <Label>Is it a pattern?</Label>
            <ChipRow>
              <Chip label="Just an idea" selected={!input.is_pattern} onPress={() => set('is_pattern', false)} />
              <Chip label="A pattern I can follow" selected={input.is_pattern} onPress={() => set('is_pattern', true)} />
            </ChipRow>
          </View>
          <Field label="Name" placeholder="Like: Hummingbird suncatcher" value={input.title} onChangeText={(t) => set('title', t)} autoCapitalize="sentences" />
          <Field
            label="Where it’s from"
            placeholder="A book, a class, a website, a friend"
            value={input.source}
            onChangeText={(t) => set('source', t)}
          />
          <Field label="Notes" placeholder="Colors you'd use, size, who it might be for" value={input.notes} onChangeText={(t) => set('notes', t)} multiline />
          {error && <Text style={[styles.error, { color: c.danger }]}>{error}</Text>}
          <View style={styles.actions}>
            <Button label={saving ? 'Saving…' : submitLabel} onPress={save} disabled={saving} />
            <Button label="Cancel" variant="secondary" onPress={cancel} disabled={saving} />
          </View>
        </Column>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.md },
  form: { gap: space.lg },
  actions: { gap: space.sm },
  error: { fontSize: type.label, fontWeight: '700' },
});
