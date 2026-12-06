/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FRAME, GRADIENTS, GROUPS, LIGHT, VIEWBOX } from './chartresWindow.ts';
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
