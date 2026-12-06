/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FRAME, GRADIENTS, GROUPS, HUE_SHIFT, LIGHT, TIMING, VIEWBOX } from './chartresWindow.ts';
import { FROST_PNG } from './frostTexture.ts';

test('every piece of glass has a color to draw with', () => {
  for (const g of GROUPS) for (const [k] of g.runs) assert.ok(GRADIENTS[k], `${g.id} uses ${k}`);
});

test('each group has a name that works as a drawing id, and no two share one', () => {
  const ids = GROUPS.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[A-Za-z][\w-]*$/);
});

test('every group sits inside the window, and its box holds its middle', () => {
  const [x0, y0, w, h] = VIEWBOX;
  for (const g of GROUPS) {
    const [x, y, bw, bh] = g.box;
    assert.ok(x >= x0 - 4 && y >= y0 - 4 && x + bw <= x0 + w + 4 && y + bh <= y0 + h + 4, `${g.id} is outside the window`);
    assert.ok(g.cx >= x && g.cx <= x + bw && g.cy >= y && g.cy <= y + bh, `${g.id} box misses its middle`);
    assert.ok(g.runs.length > 0, `${g.id} has no glass`);
  }
});

test('the window has its three lancets, its rose, frosted panes and light', () => {
  assert.equal(FRAME.lancets.length, 3);
  assert.ok(FRAME.rose.length > 0 && FRAME.panes.length > 20);
  assert.ok(LIGHT.shafts.length > 0 && LIGHT.pools.length > 0);
  assert.ok(FROST_PNG.startsWith('data:image/png;base64,'));
});

test('the window comes together piece by piece and is whole by the time the lead closes', () => {
  assert.ok(GROUPS.length > 100, 'arrives in many small pieces, not a few big ones');
  for (const g of GROUPS) {
    assert.ok(g.t >= 0 && g.t + TIMING.flightMs <= TIMING.assembledMs, `${g.id} lands late`);
    assert.equal(g.from.length, 4);
    // snaps straight in: starts a hair from its place, no spin
    assert.ok(Math.hypot(g.from[0], g.from[1]) <= 10 && Math.abs(g.from[2]) <= 5, `${g.id} flies too far`);
  }
  // From the sill up: the lowest panels set off before the lancets' tips.
  const lancet = GROUPS.filter((g) => !g.id.startsWith('R-'));
  const low = lancet.filter((g) => g.cy > 170).map((g) => g.t);
  const high = lancet.filter((g) => g.cy < 20).map((g) => g.t);
  assert.ok(Math.max(...low) < Math.min(...high));
});

test('the light has shafts that breathe on their own beats, and sparks to twinkle', () => {
  for (const s of LIGHT.shafts) {
    assert.ok(s.bands.length >= 5, 'each shaft is several bands of color');
    assert.ok(s.paths.every(([j]) => s.segs[j]), 'every shape has its segment');
    assert.ok(s.period >= 2000 && s.low > 0 && s.low < 1);
    assert.ok(s.phase >= 0 && s.phase <= 1);
    assert.ok(s.hue[0] > s.period, 'the color drifts slower than the light breathes');
  }
  // the light is the window's colors, not one tint, and it shifts toward others
  const colors = new Set(LIGHT.shafts.flatMap((s) => s.bands.map((b) => b[1])));
  assert.ok(colors.size >= 3);
  assert.ok(LIGHT.shafts.some((s) => s.bands.some((b) => b[1] !== b[2])));
  assert.ok(HUE_SHIFT > 0 && HUE_SHIFT < 1);
  for (const p of LIGHT.pools) assert.ok(LIGHT.shafts[p.shaft], 'every pool lies under a shaft');
  assert.ok(new Set(LIGHT.shafts.map((s) => s.period)).size > 1);
  assert.ok(LIGHT.glints.length >= 8);
  // it all starts together: the first sparks come within a second or so of the light
  assert.ok(LIGHT.glints.every((g) => g[3] <= 1200));
});
