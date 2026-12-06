// The idea board: pictures and patterns she wants to keep. Pure rules only.

export type IdeaInput = { title: string; is_pattern: boolean; photo_uri: string | null; source: string; notes: string };

export type IdeaFields = { title: string; is_pattern: 0 | 1; photo_uri: string | null; source: string | null; notes: string | null };

export const emptyIdeaInput = (isPattern = false): IdeaInput => ({ title: '', is_pattern: isPattern, photo_uri: null, source: '', notes: '' });

/** A photo or a name is enough. With only a photo, it's called "Idea from <date>". */
export function validateIdeaInput(
  input: IdeaInput,
  today: string,
): { ok: true; value: IdeaFields } | { ok: false; error: string } {
  const title = input.title.trim();
  if (!title && !input.photo_uri) return { ok: false, error: 'Add a photo or give it a name.' };
  return {
    ok: true,
    value: {
      title: title || `${input.is_pattern ? 'Pattern' : 'Idea'} from ${today}`,
      is_pattern: input.is_pattern ? 1 : 0,
      photo_uri: input.photo_uri,
      source: input.source.trim() || null,
      notes: input.notes.trim() || null,
    },
  };
}
