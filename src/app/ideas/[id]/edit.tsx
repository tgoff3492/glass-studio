import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { IdeaForm } from '@/components/ideas/IdeaForm';
import { getIdea, updateIdea } from '@/db/ideasRepo';
import type { Idea } from '@/db/types';
import { dataChanged } from '@/lib/dataChanged';
import { useColors } from '@/theme/theme';

export default function EditIdeaScreen() {
  const db = useSQLiteContext();
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [idea, setIdea] = useState<Idea | null>(null);
  useEffect(() => {
    getIdea(db, id).then(setIdea);
  }, [db, id]);
  if (!idea) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.background }}>
        <ActivityIndicator color={c.accent} />
      </View>
    );
  }
  return (
    <IdeaForm
      initial={{ title: idea.title, is_pattern: idea.is_pattern === 1, photo_uri: idea.photo_uri, source: idea.source ?? '', notes: idea.notes ?? '' }}
      submitLabel="Save changes"
      onSubmit={async (fields) => {
        await updateIdea(db, idea.id, fields);
        dataChanged();
        router.back();
      }}
      onCancel={() => router.back()}
    />
  );
}
