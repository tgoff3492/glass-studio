import type { Coe, GlassKind, GlassType, ProjectKind, QuantityUnit, SupplyCategory } from '../db/types.ts';
import { kindLabel } from './glass.ts';

// "What can I make with what I have?" Small, well-known hobby projects matched against her
// glass. Fused ideas only ever mix glass of one COE. Scrap is used first, since that's
// usually what she wants to use up. Pure, so it can be tested without a phone.

export type StashGlass = {
  id: string;
  color_name: string;
  kind: GlassKind;
  coe: Coe | null;
  color_family: string | null;
  glass_type: GlassType | null;
  quantity: number;
  unit: QuantityUnit;
  /** Sheets tracked by size. Inches, any order. */
  sizes: { width: number; height: number; count: number }[];
};

export type Use = { id: string; label: string; note: string };

export type Suggestion = {
  key: string;
  title: string;
  kind: ProjectKind;
  /** For fused ideas, the COE all its glass shares. */
  coe: Coe | null;
  blurb: string;
  uses: Use[];
  /** Things to know or get, in plain words. */
  tips: string[];
};

/** A sheet with no sizes recorded is counted as a 12×12, the size most often sold to hobbyists. */
const ASSUMED_SHEET = 12;

/** How many w×h pieces this glass could give. Scrap and loose glass are too small to count on. */
export function piecesAtLeast(g: StashGlass, w: number, h: number): number {
  const fit = (sw: number, sh: number) => Math.max(Math.floor(sw / w) * Math.floor(sh / h), Math.floor(sw / h) * Math.floor(sh / w));
  if (g.sizes.length > 0) return g.sizes.reduce((n, s) => n + s.count * fit(s.width, s.height), 0);
  if (g.kind === 'sheet' && g.unit === 'sheet') return Math.floor(g.quantity) * fit(ASSUMED_SHEET, ASSUMED_SHEET);
  if (g.unit === 'sq_in') return Math.floor(g.quantity / (w * h));
  return 0;
}

const isClear = (g: StashGlass) => g.color_family === 'clear' || g.glass_type === 'clear';

const BITS: GlassKind[] = ['scrap', 'dichroic', 'confetti', 'noodle', 'stringer', 'frit', 'powder', 'sheet'];
const rank = (g: StashGlass) => BITS.indexOf(g.kind);

/**
 * Up to `n` glasses in different colours, scrap first, spread across colour families
 * before doubling up on one.
 */
function pickColors(cands: StashGlass[], n: number, skip: Set<string> = new Set()): StashGlass[] {
  const sorted = cands.filter((g) => !skip.has(g.id) && !isClear(g)).sort((a, b) => rank(a) - rank(b));
  const out: StashGlass[] = [];
  const names = new Set<string>();
  const families = new Set<string>();
  for (const pass of [0, 1]) {
    for (const g of sorted) {
      if (out.length === n) return out;
      const name = g.color_name.trim().toLowerCase();
      if (names.has(name)) continue;
      if (pass === 0 && g.color_family && families.has(g.color_family)) continue;
      out.push(g);
      names.add(name);
      if (g.color_family) families.add(g.color_family);
    }
  }
  return out;
}

const label = (g: StashGlass) => (g.kind === 'sheet' ? g.color_name : `${g.color_name} ${kindLabel(g.kind).toLowerCase()}`);
const glassUse = (g: StashGlass, note: string): Use => ({ id: g.id, label: label(g), note });
const colorNote = (g: StashGlass) => (g.kind === 'frit' || g.kind === 'powder' ? 'a sprinkle' : g.kind === 'sheet' ? 'a few small pieces' : 'a few pieces');

/** A base piece of at least w×h, clear first, then dark or white, then anything. */
function pickBase(glass: StashGlass[], w: number, h: number, count = 1): StashGlass | null {
  const fits = glass.filter((g) => piecesAtLeast(g, w, h) >= count);
  const order = (g: StashGlass) => (isClear(g) ? 0 : g.color_family === 'black' || g.color_family === 'white' ? 1 : 2);
  return fits.sort((a, b) => order(a) - order(b))[0] ?? null;
}

function fusedIdeas(group: StashGlass[], coe: Coe, supplies: Set<SupplyCategory>): Suggestion[] {
  const out: Suggestion[] = [];
  const add = (s: Omit<Suggestion, 'kind' | 'coe' | 'key'> & { key: string }) => out.push({ ...s, key: `${s.key}-${coe}`, kind: 'fused', coe });
  const bits = group.filter((g) => ['scrap', 'dichroic', 'confetti', 'noodle', 'stringer', 'sheet'].includes(g.kind));
  const scrap = group.filter((g) => g.kind === 'scrap');
  const frit = group.filter((g) => g.kind === 'frit' || g.kind === 'powder');
  const dichroic = group.filter((g) => g.kind === 'dichroic');

  // Suncatcher: three or more colours, on clear if she has it.
  const sunColors = pickColors(bits, 4);
  if (sunColors.length >= 3) {
    const base = pickBase(group.filter(isClear), 4, 4);
    add({
      key: 'suncatcher',
      title: 'Fused suncatcher',
      blurb: 'Small pieces of colour fused onto clear. Hang it in a sunny window.',
      uses: [...(base ? [glassUse(base, 'a 4×4 or larger base')] : []), ...sunColors.map((g) => glassUse(g, colorNote(g)))],
      tips: base ? ['Drill a hole after firing, or fuse in a wire loop, to hang it.'] : ['With no clear base, overlap the pieces so they fuse into one.'],
    });
  }

  // Ornaments: a good way to use up offcuts.
  if (scrap.length > 0) {
    const colors = pickColors([...scrap, ...bits, ...frit], 4);
    if (colors.length >= 2) {
      add({
        key: 'ornaments',
        title: 'Holiday ornaments',
        blurb: 'Stack offcuts into little trees, stars or snowflakes. Fire several at once.',
        uses: colors.map((g) => glassUse(g, colorNote(g))),
        tips: ['Fuse in a loop of fine silver or high-temperature wire to hang them.'],
      });
    }
  }

  // Coasters: four 4×4 bases, decorated.
  const coasterBase = pickBase(group.filter((g) => g.kind === 'sheet'), 4, 4, 4);
  if (coasterBase) {
    const deco = pickColors([...scrap, ...frit, ...bits], 3, new Set([coasterBase.id]));
    if (deco.length >= 2) {
      add({
        key: 'coasters',
        title: 'Set of 4 coasters',
        blurb: 'Four 4×4 squares with a simple design on each. A good gift.',
        uses: [glassUse(coasterBase, 'four 4×4 squares'), ...deco.map((g) => glassUse(g, colorNote(g)))],
        tips: ['Stick felt dots on the bottom after firing.'],
      });
    }
  }

  // Pendants and earrings: small pieces, dichroic if she has it.
  const jewelColors = pickColors([...dichroic, ...scrap], 3);
  if (dichroic.length > 0 || jewelColors.length >= 2) {
    add({
      key: 'jewelry',
      title: 'Pendants and earrings',
      blurb: 'Tiny stacked pieces, an inch or so across. Quick to cut and fire.',
      uses: jewelColors.map((g) => glassUse(g, g.kind === 'dichroic' ? 'small pieces on top' : 'small pieces')),
      tips: ['Glue on bails or earring hooks after firing.'],
    });
  }

  // Small dish: a 6×6 base, decorated, then slumped.
  const dishBase = pickBase(group.filter((g) => g.kind === 'sheet'), 6, 6);
  if (dishBase) {
    const deco = pickColors([...frit, ...scrap, ...bits], 3, new Set([dishBase.id]));
    if (deco.length >= 2) {
      add({
        key: 'dish',
        title: 'Small slumped dish',
        blurb: 'Fuse a design on a 6×6 square, then slump it into a dish in a second firing.',
        uses: [glassUse(dishBase, 'a 6×6 base'), ...deco.map((g) => glassUse(g, colorNote(g)))],
        tips: supplies.has('mold') ? ['Slump it over one of your molds.'] : ['You’ll need a small slumping mold; there isn’t one in your supplies yet.'],
      });
    }
  }

  // Frit painting: frit and powder sprinkled on a tile.
  const fritColors = pickColors(frit, 4);
  const tileBase = pickBase(group.filter((g) => g.kind === 'sheet'), 4, 4);
  if (fritColors.length >= 2 && tileBase) {
    add({
      key: 'frit-tile',
      title: 'Frit painting tile',
      blurb: 'Sprinkle frit and powder on a tile like paint. Flowers and landscapes work well.',
      uses: [glassUse(tileBase, 'a 4×4 or larger tile'), ...fritColors.map((g) => glassUse(g, 'a sprinkle'))],
      tips: [],
    });
  }

  // Wind chime: lots of colours of scrap.
  const chime = pickColors(scrap, 6);
  if (chime.length >= 4) {
    add({
      key: 'chime',
      title: 'Wind chime',
      blurb: 'Fuse scrap into strips or drops, then hang them on fishing line from a driftwood or glass bar.',
      uses: chime.map((g) => glassUse(g, 'a few pieces')),
      tips: ['Fuse in wire loops so each piece can hang.'],
    });
  }
  return out;
}

function stainedIdeas(glass: StashGlass[], supplies: Set<SupplyCategory>): Suggestion[] {
  const out: Suggestion[] = [];
  const pieces = glass.filter((g) => g.kind === 'sheet' || g.kind === 'scrap');
  const colors = pickColors(pieces, 4);
  if (colors.length >= 3) {
    const missing = [!supplies.has('foil') && 'copper foil', !supplies.has('solder') && 'solder'].filter(Boolean);
    out.push({
      key: 'stained-suncatcher',
      title: 'Stained glass suncatcher',
      kind: 'stained',
      coe: null,
      blurb: 'A simple foiled shape, like a heart, bird or flower, about 6 inches across. COE doesn’t matter here.',
      uses: colors.map((g) => glassUse(g, g.kind === 'scrap' ? 'a few pieces' : 'a small piece')),
      tips: missing.length ? [`You’ll need ${missing.join(' and ')}; ${missing.length === 1 ? 'it isn’t' : 'they aren’t'} in your supplies yet.`] : [],
    });
  }
  const scrap = glass.filter((g) => g.kind === 'scrap');
  const scrapPieces = scrap.reduce((n, g) => n + (g.unit === 'piece' ? g.quantity : 0), 0);
  const mosaic = pickColors(scrap, 5);
  if (scrapPieces >= 10 && mosaic.length >= 3) {
    out.push({
      key: 'mosaic',
      title: 'Mosaic stepping stone or frame',
      kind: 'stained',
      coe: null,
      blurb: 'Nip scrap into small bits and set them in a pattern. Any COE works.',
      uses: mosaic.map((g) => glassUse(g, 'nipped into small bits')),
      tips: ['You’ll need grout, and a stepping-stone form or a wooden frame.'],
    });
  }
  return out;
}

/** The ideas her glass can make, those using the most scrap first. */
export function whatCanIMake(glass: StashGlass[], supplies: SupplyCategory[] = [], limit = 8): Suggestion[] {
  const have = glass.filter((g) => g.quantity > 0 || g.sizes.some((s) => s.count > 0));
  const sup = new Set(supplies);
  const ideas = [
    ...([90, 96] as Coe[]).flatMap((coe) => fusedIdeas(have.filter((g) => g.coe === coe), coe, sup)),
    ...stainedIdeas(have, sup),
  ];
  const kinds = new Map(have.map((g) => [g.id, g.kind]));
  const scrapUsed = (s: Suggestion) => s.uses.filter((u) => kinds.get(u.id) === 'scrap').length;
  return ideas
    .map((s, i) => ({ s, i, n: scrapUsed(s) }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.s);
}

/** The new project's notes: what to use, and the tips. */
export function suggestionNotes(s: Suggestion): string {
  const lines = ['Started from “What can I make”.', '', 'Glass to use:', ...s.uses.map((u) => `• ${u.label}: ${u.note}`)];
  if (s.tips.length) lines.push('', ...s.tips);
  return lines.join('\n');
}
