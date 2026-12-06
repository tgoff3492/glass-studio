import type { IdeaFields } from '../domain/ideas.ts';
import type { ProjectFields } from '../domain/projects.ts';
import type { QueryDb } from './glassRepo.ts';
import { newId, nowIso } from './ids.ts';
import { createProject } from './projectsRepo.ts';
import type { Idea, ProjectKind, ProjectStatus } from './types.ts';

export type IdeaListItem = Idea & { made_count: number };

export function listIdeas(db: QueryDb, show: 'all' | 'patterns' | 'ideas' = 'all'): Promise<IdeaListItem[]> {
  const where = show === 'patterns' ? ' WHERE i.is_pattern = 1' : show === 'ideas' ? ' WHERE i.is_pattern = 0' : '';
  return db.getAllAsync<IdeaListItem>(
    `SELECT i.*, (SELECT COUNT(*) FROM projects p WHERE p.idea_id = i.id) AS made_count FROM ideas i${where} ORDER BY i.created_at DESC`,
    [],
  );
}

export function getIdea(db: QueryDb, id: string): Promise<Idea | null> {
  return db.getFirstAsync<Idea>('SELECT * FROM ideas WHERE id = ?', [id]);
}

export async function createIdea(db: QueryDb, f: IdeaFields): Promise<string> {
  const id = newId();
  const now = nowIso();
  await db.runAsync('INSERT INTO ideas (id, title, is_pattern, photo_uri, source, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
    id,
    f.title,
    f.is_pattern,
    f.photo_uri,
    f.source,
    f.notes,
    now,
    now,
  ]);
  return id;
}

export async function updateIdea(db: QueryDb, id: string, f: IdeaFields): Promise<void> {
  await db.runAsync('UPDATE ideas SET title = ?, is_pattern = ?, photo_uri = ?, source = ?, notes = ?, updated_at = ? WHERE id = ?', [
    f.title,
    f.is_pattern,
    f.photo_uri,
    f.source,
    f.notes,
    nowIso(),
    id,
  ]);
}

/**
 * Deletes an idea and returns its photo for the caller to remove. Projects made from it
 * keep their own copy of the photo; they just stop pointing back at it.
 */
export async function deleteIdea(db: QueryDb, id: string): Promise<string | null> {
  const idea = await getIdea(db, id);
  if (!idea) return null;
  await db.runAsync('UPDATE projects SET idea_id = NULL, updated_at = ? WHERE idea_id = ?', [nowIso(), id]);
  await db.runAsync('DELETE FROM ideas WHERE id = ?', [id]);
  return idea.photo_uri;
}

export function projectsFromIdea(db: QueryDb, ideaId: string): Promise<{ id: string; name: string; kind: ProjectKind; status: ProjectStatus }[]> {
  return db.getAllAsync('SELECT id, name, kind, status FROM projects WHERE idea_id = ? ORDER BY created_at DESC', [ideaId]);
}

/**
 * Starts a project from an idea: its name and notes, and a copy of its photo as the
 * pattern (`patternCopy`, made by the caller, so deleting one never deletes the other).
 */
export async function startProjectFromIdea(db: QueryDb, idea: Idea, kind: ProjectKind, patternCopy: string | null): Promise<string> {
  const notes = [idea.notes, idea.source ? `From: ${idea.source}` : null].filter(Boolean).join('\n\n') || null;
  const fields: ProjectFields = { name: idea.title, kind, notes };
  return createProject(db, fields, { ideaId: idea.id, patternPhoto: patternCopy });
}
