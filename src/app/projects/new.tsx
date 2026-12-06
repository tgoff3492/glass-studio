import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { ProjectForm } from '@/components/projects/ProjectForm';
import { createProject } from '@/db/projectsRepo';

export default function NewProjectScreen() {
  const db = useSQLiteContext();
  // From the gallery: something she finished before, which goes straight in as done.
  const { finished } = useLocalSearchParams<{ finished?: string }>();
  const done = finished === '1';
  return (
    <>
      {done && <Stack.Screen options={{ title: 'Add a finished piece' }} />}
      <ProjectForm
        initial={{ name: '', kind: done ? 'fused' : 'stained', notes: '' }}
        submitLabel={done ? 'Add to gallery' : 'Start project'}
        onSubmit={async (fields) => {
          const id = await createProject(db, fields, { finished: done });
          if (done) router.replace({ pathname: '/gallery/[id]', params: { id } });
          else router.replace({ pathname: '/projects/[id]', params: { id } });
        }}
        onCancel={() => router.back()}
      />
    </>
  );
}
