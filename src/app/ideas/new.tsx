import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { IdeaForm } from '@/components/ideas/IdeaForm';
import { createIdea } from '@/db/ideasRepo';
import { emptyIdeaInput } from '@/domain/ideas';
import { dataChanged } from '@/lib/dataChanged';

export default function NewIdeaScreen() {
  const db = useSQLiteContext();
  const { pattern } = useLocalSearchParams<{ pattern?: string }>();
  return (
    <IdeaForm
      initial={emptyIdeaInput(pattern === '1')}
      submitLabel="Save to idea board"
      onSubmit={async (fields) => {
        const id = await createIdea(db, fields);
        dataChanged();
        router.replace({ pathname: '/ideas/[id]', params: { id } });
      }}
      onCancel={() => router.back()}
    />
  );
}
