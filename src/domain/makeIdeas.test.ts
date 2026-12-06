/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { piecesAtLeast, suggestionNotes, whatCanIMake, type StashGlass } from './makeIdeas.ts';

let n = 0;
const g = (o: Partial<StashGlass>): StashGlass => ({
  id: `g${++n}`,
  color_name: `Color ${n}`,
  kind: 'scrap',
  coe: 96,
  color_family: null,
  glass_type: null,
  quantity: 3,
  unit: 'piece',
  sizes: [],
  ...o,
});

test('how many pieces a sheet can give', () => {
  assert.equal(piecesAtLeast(g({ kind: 'sheet', unit: 'sheet', sizes: [{ width: 8, height: 12, count: 1 }] }), 4, 4), 6);
  assert.equal(piecesAtLeast(g({ kind: 'sheet', unit: 'sheet', sizes: [{ width: 12, height: 6, count: 2 }] }), 6, 6), 4);
  assert.equal(piecesAtLeast(g({ kind: 'sheet', unit: 'sheet', quantity: 1 }), 6, 6), 4, 'no sizes: counted as a 12×12');
  assert.equal(piecesAtLeast(g({ kind: 'scrap' }), 4, 4), 0);
});

test('nothing to suggest from an empty studio', () => {
  assert.deepEqual(whatCanIMake([]), []);
});

test('fused ideas never mix COE 90 and 96', () => {
  const stash = [
    g({ color_name: 'Red', color_family: 'red', coe: 90 }),
    g({ color_name: 'Blue', color_family: 'blue', coe: 96 }),
    g({ color_name: 'Green', color_family: 'green', coe: 96 }),
  ];
  const ideas = whatCanIMake(stash).filter((s) => s.kind === 'fused');
  for (const s of ideas) {
    const coes = new Set(s.uses.map((u) => stash.find((x) => x.id === u.id)!.coe));
    assert.equal(coes.size, 1, `${s.title} mixes COE`);
    assert.ok(coes.has(s.coe!));
  }
  assert.ok(!ideas.some((s) => s.coe === 90 && s.uses.length > 1));
});

test('scrap in several colours suggests ornaments, a suncatcher and a wind chime, scrap first', () => {
  const stash = ['red', 'orange', 'yellow', 'green', 'blue'].map((f) => g({ color_name: f, color_family: f, quantity: 4 }));
  stash.push(g({ kind: 'sheet', unit: 'sheet', color_name: 'Clear', color_family: 'clear', glass_type: 'clear', sizes: [{ width: 12, height: 12, count: 1 }] }));
  const ideas = whatCanIMake(stash);
  const titles = ideas.map((s) => s.title);
  for (const t of ['Holiday ornaments', 'Fused suncatcher', 'Wind chime', 'Set of 4 coasters', 'Small slumped dish']) assert.ok(titles.includes(t), t);
  const sun = ideas.find((s) => s.title === 'Fused suncatcher')!;
  assert.equal(sun.uses[0].label, 'Clear', 'the clear sheet is the base');
  assert.ok(sun.uses.slice(1).every((u) => u.label.endsWith('scrap')));
  assert.equal(new Set(sun.uses.map((u) => u.label)).size, sun.uses.length, 'each colour once');
  const dish = ideas.find((s) => s.title === 'Small slumped dish')!;
  assert.match(dish.tips[0], /slumping mold/);
  assert.match(whatCanIMake(stash, ['mold']).find((s) => s.title === 'Small slumped dish')!.tips[0], /your molds/);
});

test('frit and a tile suggest a frit painting; dichroic suggests jewelry', () => {
  const stash = [
    g({ kind: 'frit', unit: 'oz', color_name: 'Yellow', color_family: 'yellow' }),
    g({ kind: 'powder', unit: 'oz', color_name: 'Green', color_family: 'green' }),
    g({ kind: 'sheet', unit: 'sheet', color_name: 'White', color_family: 'white', sizes: [{ width: 6, height: 6, count: 1 }] }),
    g({ kind: 'dichroic', unit: 'piece', color_name: 'Rainbow', color_family: 'multi' }),
  ];
  const titles = whatCanIMake(stash).map((s) => s.title);
  assert.ok(titles.includes('Frit painting tile'));
  assert.ok(titles.includes('Pendants and earrings'));
});

test('stained ideas work across COEs and say what supplies are missing', () => {
  const stash = [
    g({ kind: 'sheet', unit: 'sheet', coe: 90, color_name: 'Amber', color_family: 'orange' }),
    g({ kind: 'sheet', unit: 'sheet', coe: 96, color_name: 'Sky', color_family: 'blue' }),
    g({ kind: 'sheet', unit: 'sheet', coe: null, color_name: 'Moss', color_family: 'green' }),
  ];
  const stained = whatCanIMake(stash).find((s) => s.kind === 'stained')!;
  assert.equal(stained.title, 'Stained glass suncatcher');
  assert.match(stained.tips[0], /copper foil and solder/);
  assert.match(whatCanIMake(stash, ['foil']).find((s) => s.kind === 'stained')!.tips[0], /solder; it isn’t/);
  assert.deepEqual(whatCanIMake(stash, ['foil', 'solder']).find((s) => s.kind === 'stained')!.tips, []);
});

test('used-up glass is left out, and the notes list what to use', () => {
  const stash = [g({ quantity: 0, color_family: 'red' }), g({ quantity: 0, color_family: 'blue' }), g({ quantity: 0, color_family: 'green' })];
  assert.deepEqual(whatCanIMake(stash), []);
  const s = whatCanIMake(['red', 'blue', 'green'].map((f) => g({ color_name: f, color_family: f })))[0];
  assert.match(suggestionNotes(s), /Glass to use:\n• red scrap: /);
});
