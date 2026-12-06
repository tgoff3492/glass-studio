import type { StashGlass } from '../domain/makeIdeas.ts';
import type { QueryDb } from './glassRepo.ts';
import type { GlassItem, SupplyCategory } from './types.ts';

/** Her glass with its sheet sizes, and the kinds of supplies she has, for "What can I make". */
export async function loadStash(db: QueryDb): Promise<{ glass: StashGlass[]; supplies: SupplyCategory[] }> {
  const [items, sizes, supplies] = await Promise.all([
    db.getAllAsync<GlassItem>('SELECT * FROM glass_items WHERE quantity > 0 ORDER BY created_at', []),
    db.getAllAsync<{ glass_item_id: string; width_in: number; height_in: number; count: number }>(
      'SELECT glass_item_id, width_in, height_in, count FROM glass_pieces WHERE count > 0',
      [],
    ),
    db.getAllAsync<{ category: SupplyCategory }>('SELECT DISTINCT category FROM supplies WHERE quantity > 0', []),
  ]);
  return {
    glass: items.map((g) => ({
      id: g.id,
      color_name: g.color_name,
      kind: g.kind,
      coe: g.coe,
      color_family: g.color_family,
      glass_type: g.glass_type,
      quantity: g.quantity,
      unit: g.unit,
      sizes: sizes.filter((s) => s.glass_item_id === g.id).map((s) => ({ width: s.width_in, height: s.height_in, count: s.count })),
    })),
    supplies: supplies.map((s) => s.category),
  };
}
