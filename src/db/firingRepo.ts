import type { FiringFields } from '../domain/firing.ts';
import type { QueryDb } from './glassRepo.ts';
import { newId, nowIso } from './ids.ts';
import type { FiringNote, FiringResult, ProjectKind } from './types.ts';

// Firing notes belong to a piece. The kiln notes list shows them all together, so she can
// look back at what worked.

export function listFiringNotes(db: QueryDb, projectId: string): Promise<FiringNote[]> {
  return db.getAllAsync<FiringNote>('SELECT * FROM firing_notes WHERE project_id = ? ORDER BY fired_on DESC, created_at DESC', [projectId]);
}

export function getFiringNote(db: QueryDb, id: string): Promise<FiringNote | null> {
  return db.getFirstAsync<FiringNote>('SELECT * FROM firing_notes WHERE id = ?', [id]);
}

export async function createFiringNote(db: QueryDb, projectId: string, f: FiringFields): Promise<string> {
  const id = newId();
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO firing_notes (id, project_id, fired_on, process, settings, result, result_notes, before_photo_uri, after_photo_uri, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, projectId, f.fired_on, f.process, f.settings, f.result, f.result_notes, f.before_photo_uri, f.after_photo_uri, now, now],
  );
  await db.runAsync('UPDATE projects SET updated_at = ? WHERE id = ?', [now, projectId]);
  return id;
}

export async function updateFiringNote(db: QueryDb, id: string, f: FiringFields): Promise<void> {
  await db.runAsync(
    `UPDATE firing_notes SET fired_on = ?, process = ?, settings = ?, result = ?, result_notes = ?, before_photo_uri = ?, after_photo_uri = ?, updated_at = ?
     WHERE id = ?`,
    [f.fired_on, f.process, f.settings, f.result, f.result_notes, f.before_photo_uri, f.after_photo_uri, nowIso(), id],
  );
}

/** Deletes a note and returns its photo files, for the caller to remove. */
export async function deleteFiringNote(db: QueryDb, id: string): Promise<string[]> {
  const note = await getFiringNote(db, id);
  if (!note) return [];
  await db.runAsync('DELETE FROM firing_notes WHERE id = ?', [id]);
  return [note.before_photo_uri, note.after_photo_uri].filter((u): u is string => Boolean(u));
}

export type KilnNote = FiringNote & { project_name: string; project_kind: ProjectKind };

/** Every firing, newest first, with the piece it was for. */
export function listKilnNotes(db: QueryDb, filter: { process?: string | null; result?: FiringResult | null } = {}): Promise<KilnNote[]> {
  const where: string[] = [];
  const params: string[] = [];
  if (filter.process) {
    where.push('f.process = ?');
    params.push(filter.process);
  }
  if (filter.result) {
    where.push('f.result = ?');
    params.push(filter.result);
  }
  return db.getAllAsync<KilnNote>(
    `SELECT f.*, p.name AS project_name, p.kind AS project_kind FROM firing_notes f JOIN projects p ON p.id = f.project_id` +
      (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
      ' ORDER BY f.fired_on DESC, f.created_at DESC',
    params,
  );
}

export type WhatWorked = { settings: string; project_name: string; fired_on: string };

/**
 * Settings from firings of this kind she loved, newest first and each one once, for the
 * "Use what worked before" choices.
 */
export async function whatWorked(db: QueryDb, process: string, limit = 3): Promise<WhatWorked[]> {
  const rows = await db.getAllAsync<WhatWorked>(
    `SELECT f.settings, p.name AS project_name, f.fired_on FROM firing_notes f JOIN projects p ON p.id = f.project_id
     WHERE f.process = ? AND f.result = 'loved' AND f.settings IS NOT NULL AND f.settings != ''
     ORDER BY f.fired_on DESC, f.created_at DESC`,
    [process],
  );
  const seen = new Set<string>();
  const out: WhatWorked[] = [];
  for (const r of rows) {
    const key = r.settings.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
    if (out.length === limit) break;
  }
  return out;
}
