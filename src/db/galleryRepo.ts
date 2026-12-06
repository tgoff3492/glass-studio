import type { QueryDb } from './glassRepo.ts';
import type { ProjectKind } from './types.ts';

// The gallery is finished projects, shown by their best photo. Nothing is stored for it
// apart from who a piece was given to, which lives on the project.

/** Photos of the piece itself, newest first: progress photos and after-firing photos. */
const PIECE_PHOTOS = (projectId: string) => `
  SELECT uri, created_at AS at FROM photos WHERE owner_type = 'project' AND owner_id = ${projectId}
  UNION ALL
  SELECT after_photo_uri, fired_on || 'T23:59:59' FROM firing_notes WHERE project_id = ${projectId} AND after_photo_uri IS NOT NULL`;

/** The newest photo of the piece, falling back to its pattern. SQL for a project aliased p. */
export const COVER_SQL = `COALESCE((SELECT uri FROM (${PIECE_PHOTOS('p.id')}) ORDER BY at DESC LIMIT 1), p.pattern_photo_uri)`;

export type GalleryPiece = {
  id: string;
  name: string;
  kind: ProjectKind;
  finished_on: string | null;
  given_to: string | null;
  cover_uri: string | null;
};

export function listGallery(db: QueryDb): Promise<GalleryPiece[]> {
  return db.getAllAsync<GalleryPiece>(
    `SELECT p.id, p.name, p.kind, p.finished_on, p.given_to, ${COVER_SQL} AS cover_uri
     FROM projects p WHERE p.status = 'done'
     ORDER BY COALESCE(p.finished_on, substr(p.updated_at, 1, 10)) DESC, p.updated_at DESC`,
    [],
  );
}

/** Every photo of one piece, newest first, for swiping through. */
export async function piecePhotos(db: QueryDb, projectId: string): Promise<string[]> {
  const rows = await db.getAllAsync<{ uri: string }>(`SELECT uri FROM (${PIECE_PHOTOS('?')}) ORDER BY at DESC`, [projectId, projectId]);
  return rows.map((r) => r.uri);
}
