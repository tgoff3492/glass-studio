import { catalogId, type CatalogGlass } from '../domain/catalog.ts';
import type { QueryDb } from './glassRepo.ts';
import { nowIso } from './ids.ts';
import type { WishItem } from './types.ts';

// Glass she'd like to have, hearted from the catalog. Separate from the shopping list,
// which is things she needs; this is things she'd love.

export function listWishlist(db: QueryDb): Promise<WishItem[]> {
  return db.getAllAsync<WishItem>('SELECT * FROM wishlist ORDER BY created_at DESC', []);
}

export async function wishedIds(db: QueryDb): Promise<Set<string>> {
  return new Set((await db.getAllAsync<{ id: string }>('SELECT id FROM wishlist', [])).map((r) => r.id));
}

export async function addWish(db: QueryDb, g: CatalogGlass): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO wishlist (id, maker, code, name, coe, color_family, hex, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO NOTHING`,
    [catalogId(g), g.maker, g.code, g.name, g.coe, g.colorFamily, g.hex, now, now],
  );
}

export async function removeWish(db: QueryDb, id: string): Promise<void> {
  await db.runAsync('DELETE FROM wishlist WHERE id = ?', [id]);
}

/** Hearts or un-hearts a glass. Returns whether it's on the list now. */
export async function toggleWish(db: QueryDb, g: CatalogGlass): Promise<boolean> {
  const id = catalogId(g);
  const on = await db.getFirstAsync<{ id: string }>('SELECT id FROM wishlist WHERE id = ?', [id]);
  if (on) {
    await removeWish(db, id);
    return false;
  }
  await addWish(db, g);
  return true;
}
