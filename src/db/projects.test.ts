/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { emptyGlassInput, validateGlassInput, type GlassInput } from '../domain/glass.ts';
import {
  benchMinutes,
  formatMinutes,
  projectCoeWarning,
  statusChange,
  statusLabel,
  statusSteps,
  validateProjectInput,
  wouldMixCoe,
} from '../domain/projects.ts';
import { emptySupplyInput, validateSupplyInput } from '../domain/supplies.ts';
import { countLowGlass, createGlass, deleteGlass, getGlass, listGlassSizes, listLowGlass } from './glassRepo.ts';
import { addShoppingItem } from './shoppingRepo.ts';
import {
  addProjectPhoto,
  createProject,
  deleteProject,
  deleteProjectPhoto,
  describeUse,
  getProject,
  listProjectGlass,
  listProjectPhotos,
  listProjects,
  listProjectSupplies,
  projectsUsingGlass,
  returnGlass,
  cutFromSheet,
  returnSupply,
  setProjectStatus,
  updateProject,
  takeGlass,
  startTimer,
  planRepeat,
  makeAgain,
  stopTimer,
  adjustMinutes,
  takeSupply,
} from './projectsRepo.ts';
import { createSupply, getSupply } from './suppliesRepo.ts';
import { openTestDb } from './testDb.ts';

const glassFields = (o: Partial<GlassInput>) => {
  const r = validateGlassInput({ ...emptyGlassInput(o.kind), ...o });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r;
};

async function setup() {
  const t = await openTestDb();
  const cobalt = glassFields({ color_name: 'Cobalt', coe: 90, sizes: [{ width: 12, height: 12, count: 3 }, { width: 6, height: 12, count: 4 }] });
  const ids = {
    cobalt: await createGlass(t.db, cobalt.value, cobalt.sizes),
    amber: await createGlass(t.db, glassFields({ color_name: 'Amber', coe: 96, quantity: '2' }).value),
    frit: await createGlass(t.db, glassFields({ kind: 'frit', color_name: 'Clear Fine', coe: 90, quantity: '16', unit: 'oz' }).value),
    kokomo: await createGlass(t.db, glassFields({ color_name: 'Kokomo Ruby', quantity: '1' }).value),
  };
  const foil = validateSupplyInput({ ...emptySupplyInput('foil'), quantity: '3' });
  if (!foil.ok) throw new Error();
  const foilId = await createSupply(t.db, foil.value);
  return { ...t, ids, foilId };
}

// ---- rules ----

test('status steps follow the craft', () => {
  assert.ok(!statusSteps('stained').some((s) => s.value === 'firing'), 'stained never goes in the kiln');
  assert.ok(statusSteps('fused').some((s) => s.value === 'firing'));
  assert.equal(statusLabel('stained', 'assembling'), 'Foiling & soldering');
  assert.equal(statusLabel('fused', 'firing'), 'In the kiln');
});

test('status dates', () => {
  const start = statusChange({ started_on: null, finished_on: null }, 'cutting', '2026-10-24');
  assert.deepEqual(start, { status: 'cutting', started_on: '2026-10-24', finished_on: null });
  const done = statusChange({ started_on: '2026-10-01', finished_on: null }, 'done', '2026-10-24');
  assert.equal(done.finished_on, '2026-10-24');
  assert.equal(done.started_on, '2026-10-01');
  const reopened = statusChange({ started_on: '2026-10-01', finished_on: '2026-10-24' }, 'finishing', '2026-10-25');
  assert.equal(reopened.finished_on, null);
  assert.equal(statusChange({ started_on: null, finished_on: null }, 'idea', 'x').started_on, null);
});

test('COE warnings only for fused work', () => {
  assert.equal(projectCoeWarning('stained', [{ color_name: 'A', coe: 90 }, { color_name: 'B', coe: 96 }]), null);
  assert.deepEqual(projectCoeWarning('fused', [{ color_name: 'A', coe: 90 }, { color_name: 'B', coe: 96 }]), { kind: 'mixed', found: [90, 96] });
  assert.deepEqual(projectCoeWarning('fused', [{ color_name: 'A', coe: 90 }, { color_name: 'Ruby', coe: null }]), { kind: 'unknown', names: ['Ruby'] });
  assert.equal(projectCoeWarning('fused', [{ color_name: 'A', coe: 90 }]), null);
  assert.equal(wouldMixCoe([90, null], 96), true);
  assert.equal(wouldMixCoe([90], 90), false);
  assert.equal(wouldMixCoe([90], null), false);
});

test('a project needs a name', () => {
  assert.equal(validateProjectInput({ name: ' ', kind: 'fused', notes: '' }).ok, false);
  const ok = validateProjectInput({ name: ' Sun catcher ', kind: 'fused', notes: '' });
  assert.deepEqual(ok, { ok: true, value: { name: 'Sun catcher', kind: 'fused', notes: null } });
});

// ---- data ----

test('using sized sheets takes them out of inventory, and putting back returns them', async () => {
  const { db, ids } = await setup();
  const p = await createProject(db, { name: 'Window', kind: 'stained', notes: null });

  assert.deepEqual(await takeGlass(db, p, ids.cobalt, { size: { width: 12, height: 6 }, count: 2 }), { ok: true });
  assert.deepEqual(await takeGlass(db, p, ids.cobalt, { size: { width: 6, height: 12 }, count: 1 }), { ok: true });
  let sizes = await listGlassSizes(db, ids.cobalt);
  assert.equal(sizes.find((s) => s.width === 6)?.count, 1);
  assert.equal((await getGlass(db, ids.cobalt))?.quantity, 4);

  const lines = await listProjectGlass(db, p);
  assert.equal(lines.length, 1, 'same glass and size adds up on one line');
  assert.equal(describeUse(lines[0]), '3 × 6×12');

  const tooMany = await takeGlass(db, p, ids.cobalt, { size: { width: 12, height: 12 }, count: 5 });
  assert.deepEqual(tooMany, { ok: false, message: 'You have 3 of 12×12.' });

  await returnGlass(db, lines[0].id);
  sizes = await listGlassSizes(db, ids.cobalt);
  assert.equal(sizes.find((s) => s.width === 6)?.count, 4);
  assert.equal((await listProjectGlass(db, p)).length, 0);
});

test('using an amount of frit or counted sheets', async () => {
  const { db, ids } = await setup();
  const p = await createProject(db, { name: 'Bowl', kind: 'fused', notes: null });
  assert.deepEqual(await takeGlass(db, p, ids.frit, { quantity: 4.5 }), { ok: true });
  assert.equal((await getGlass(db, ids.frit))?.quantity, 11.5);
  assert.deepEqual(await takeGlass(db, p, ids.frit, { quantity: 20 }), { ok: false, message: 'You have 11.5 oz.' });
  assert.deepEqual(await takeGlass(db, p, ids.frit, { quantity: 0 }), { ok: false, message: 'Enter how much you used.' });
  const [line] = await listProjectGlass(db, p);
  assert.equal(describeUse(line), '4.5 oz');
  await returnGlass(db, line.id);
  assert.equal((await getGlass(db, ids.frit))?.quantity, 16);
});

test('supplies used and put back', async () => {
  const { db, foilId } = await setup();
  const p = await createProject(db, { name: 'Lamp', kind: 'stained', notes: null });
  assert.deepEqual(await takeSupply(db, p, foilId, 1), { ok: true });
  assert.deepEqual(await takeSupply(db, p, foilId, 0.5), { ok: true });
  assert.equal((await getSupply(db, foilId))?.quantity, 1.5);
  const [line] = await listProjectSupplies(db, p);
  assert.equal(line.quantity, 1.5);
  assert.equal(line.name, 'Copper foil');
  assert.deepEqual(await takeSupply(db, p, foilId, 5), { ok: false, message: 'You have 1.5 rolls.' });
  await returnSupply(db, line.id);
  assert.equal((await getSupply(db, foilId))?.quantity, 3);
});

test('status and edits', async () => {
  const { db } = await setup();
  const p = await createProject(db, { name: 'Plate', kind: 'fused', notes: null });
  await setProjectStatus(db, p, 'firing');
  let proj = await getProject(db, p);
  assert.equal(proj?.status, 'firing');
  assert.ok(proj?.started_on);

  await updateProject(db, p, { name: 'Plate', kind: 'stained', notes: 'Changed my mind' });
  proj = await getProject(db, p);
  assert.equal(proj?.status, 'finishing', 'stained has no kiln step');

  await setProjectStatus(db, p, 'done');
  assert.ok((await getProject(db, p))?.finished_on);

});

test('lists, filters and photos', async () => {
  const { db, ids } = await setup();
  const a = await createProject(db, { name: 'Sunflower panel', kind: 'stained', notes: null });
  const b = await createProject(db, { name: 'Ocean bowl', kind: 'fused', notes: 'Blues and teals' });
  await setProjectStatus(db, b, 'done');
  await takeGlass(db, a, ids.kokomo, { quantity: 1 });
  const photo = await addProjectPhoto(db, a, 'file://one.jpg');

  const active = await listProjects(db, { show: 'active' });
  assert.deepEqual(active.map((p) => p.name), ['Sunflower panel']);
  assert.equal(active[0].cover_uri, 'file://one.jpg');
  assert.equal(active[0].glass_count, 1);
  assert.deepEqual((await listProjects(db, { show: 'done' })).map((p) => p.name), ['Ocean bowl']);
  assert.deepEqual((await listProjects(db, { kind: 'fused' })).map((p) => p.name), ['Ocean bowl']);
  assert.deepEqual((await listProjects(db, { search: 'teal' })).map((p) => p.name), ['Ocean bowl']);
  assert.deepEqual((await projectsUsingGlass(db, ids.kokomo)).map((p) => p.name), ['Sunflower panel']);

  assert.equal(await deleteProjectPhoto(db, photo), 'file://one.jpg');
  assert.equal((await listProjectPhotos(db, a)).length, 0);
});

test('deleting a project can put materials back, or leave them used', async () => {
  const { db, ids, foilId } = await setup();
  const keep = await createProject(db, { name: 'Used up', kind: 'fused', notes: null });
  await takeGlass(db, keep, ids.amber, { quantity: 1 });
  await addProjectPhoto(db, keep, 'file://a.jpg');
  assert.deepEqual(await deleteGlass(db, ids.amber), { deleted: false, usedInProjects: 1 });
  assert.deepEqual(await deleteProject(db, keep, false), ['file://a.jpg']);
  assert.equal((await getGlass(db, ids.amber))?.quantity, 1, 'stays used');

  const back = await createProject(db, { name: 'Never started', kind: 'stained', notes: null });
  await takeGlass(db, back, ids.cobalt, { size: { width: 12, height: 12 }, count: 1 });
  await takeSupply(db, back, foilId, 1);
  await deleteProject(db, back, true);
  assert.equal((await listGlassSizes(db, ids.cobalt)).find((s) => s.width === 12)?.count, 3);
  assert.equal((await getSupply(db, foilId))?.quantity, 3);
  assert.equal(await getProject(db, back), null);
});

// ---- cutting part of a sheet ----

test('cutting from a sheet keeps the leftover as a smaller size', async () => {
  const { db, ids } = await setup();
  const p = await createProject(db, { name: 'Window', kind: 'stained', notes: null });
  const r = await cutFromSheet(db, p, ids.cobalt, { width: 12, height: 12 }, { kind: 'size', width: 6, height: 12 });
  assert.ok(r.ok);
  const sizes = await listGlassSizes(db, ids.cobalt);
  assert.deepEqual(sizes.map((s) => [s.width, s.height, s.count]), [[12, 12, 2], [6, 12, 5]]);
  const [line] = await listProjectGlass(db, p);
  assert.equal(describeUse(line), 'Part of a 12×12');
  // Taking whole sheets of the same size later is its own line.
  assert.ok((await takeGlass(db, p, ids.cobalt, { size: { width: 12, height: 12 }, count: 1 })).ok);
  assert.equal((await listProjectGlass(db, p)).length, 2);
});

test('offcuts go to a scrap bin with the same COE, made once and reused', async () => {
  const { db, ids } = await setup();
  const p = await createProject(db, { name: 'Dish', kind: 'fused', notes: null });
  await cutFromSheet(db, p, ids.cobalt, { width: 12, height: 12 }, { kind: 'scrap' });
  await cutFromSheet(db, p, ids.cobalt, { width: 6, height: 12 }, { kind: 'scrap' });
  const scrap = (await db.getAllAsync<{ kind: string; coe: number; quantity: number; color_name: string }>(
    "SELECT kind, coe, quantity, color_name FROM glass_items WHERE kind = 'scrap'",
    [],
  )).map((r) => ({ ...r }));
  assert.deepEqual(scrap, [{ kind: 'scrap', coe: 90, quantity: 2, color_name: 'Cobalt' }]);
});

test('a cut sheet is not put back whole', async () => {
  const { db, ids } = await setup();
  const p = await createProject(db, { name: 'Lamp', kind: 'stained', notes: null });
  await cutFromSheet(db, p, ids.cobalt, { width: 12, height: 12 }, { kind: 'none' });
  const [line] = await listProjectGlass(db, p);
  await returnGlass(db, line.id);
  assert.equal((await listGlassSizes(db, ids.cobalt)).find((s) => s.width === 12)?.count, 2);
  assert.equal((await listProjectGlass(db, p)).length, 0);
});

test('the leftover must be smaller than the sheet', async () => {
  const { db, ids } = await setup();
  const p = await createProject(db, { name: 'X', kind: 'stained', notes: null });
  const r = await cutFromSheet(db, p, ids.cobalt, { width: 6, height: 12 }, { kind: 'size', width: 12, height: 12 });
  assert.equal(r.ok, false);
  assert.equal((await listGlassSizes(db, ids.cobalt)).find((s) => s.width === 6)?.count, 4);
});

test('glass at or below its "remind me" amount is on the shopping list until added by hand', async () => {
  const { db } = await setup();
  const r = glassFields({ color_name: 'Clear', quantity: '1', min_quantity: '2' });
  const id = await createGlass(db, r.value);
  assert.deepEqual((await listLowGlass(db)).map((g) => g.id), [id]);
  await addShoppingItem(db, { label: 'Clear', source_type: 'glass', source_id: id });
  assert.equal(await countLowGlass(db), 0);
});

test('the bench timer adds up time, survives across calls, and can be adjusted', async () => {
  const { db, raw } = await setup();
  const p = await createProject(db, { name: 'Panel', kind: 'stained', notes: null });
  await startTimer(db, p);
  // Pretend it started 95 minutes ago.
  raw.prepare('UPDATE projects SET timer_started_at = ? WHERE id = ?').run(new Date(Date.now() - 95 * 60_000).toISOString(), p);
  assert.equal(benchMinutes((await getProject(db, p))!, new Date()), 95);
  await stopTimer(db, p);
  const stopped = (await getProject(db, p))!;
  assert.equal(stopped.minutes_spent, 95);
  assert.equal(stopped.timer_started_at, null);
  await adjustMinutes(db, p, -200);
  assert.equal((await getProject(db, p))!.minutes_spent, 0);
  assert.equal(formatMinutes(95), '1 h 35 min');
  assert.equal(formatMinutes(120), '2 h');
  assert.equal(formatMinutes(5), '5 min');
});

// ---- make this again ----

test('make this again counts how many more, copies the glass, and lists sheets still to cut', async () => {
  const { db, ids, foilId } = await setup();
  const p = await createProject(db, { name: 'Sunflower', kind: 'stained', notes: 'Use the yellow streaky.' });
  assert.ok((await takeGlass(db, p, ids.cobalt, { size: { width: 6, height: 12 }, count: 2 })).ok); // 4 → 2 left
  await cutFromSheet(db, p, ids.cobalt, { width: 12, height: 12 }, { kind: 'scrap' }); // 3 → 2 left
  assert.ok((await takeSupply(db, p, foilId, 1)).ok); // 3 → 2 left

  const plan = await planRepeat(db, p);
  assert.equal(plan.canMake, 1); // 2 × 6×12 needs 2: once
  assert.deepEqual(plan.lines.map((l) => [l.need, l.times, l.cut]), [
    ['Cut from a 12×12', 2, true],
    ['2 × 6×12', 1, false],
    ['1 roll', 2, false],
  ]);

  const r = await makeAgain(db, p);
  assert.ok(r.ok);
  const copy = (await getProject(db, r.id))!;
  assert.equal(copy.name, 'Sunflower #2');
  assert.match(copy.notes ?? '', /Use the yellow streaky\.\n\nStill to cut:\n• Cobalt, from a 12×12/);
  assert.deepEqual((await listProjectGlass(db, r.id)).map((g) => describeUse(g)), ['2 × 6×12']);
  assert.equal((await listGlassSizes(db, ids.cobalt)).find((s) => s.width === 6)?.count, 0);

  // Now there isn't enough for a third.
  const again = await makeAgain(db, r.id);
  assert.ok(!again.ok && /Not enough/.test(again.message));
  assert.equal((await planRepeat(db, r.id)).canMake, 0);
});

test('copies are numbered after the highest one', async () => {
  const { db, ids } = await setup();
  const p = await createProject(db, { name: 'Coaster', kind: 'fused', notes: null });
  // No materials means nothing to measure "how many more" by.
  assert.equal((await planRepeat(db, p)).canMake, 0);
  assert.ok((await takeGlass(db, p, ids.frit, { quantity: 2 })).ok);
  await createProject(db, { name: 'Coaster #4', kind: 'fused', notes: null });
  await createProject(db, { name: 'Coaster #2', kind: 'fused', notes: null });
  assert.equal((await planRepeat(db, p)).canMake, 7);
  const r = await makeAgain(db, p);
  assert.ok(r.ok);
  assert.equal((await getProject(db, r.id))?.name, 'Coaster #5');
});

test('if taking glass fails partway, the inventory is left as it was', async () => {
  const { db } = await openTestDb();
  const r = validateGlassInput({ ...emptyGlassInput('sheet'), color_name: 'Teal', coe: 96, sizes: [{ width: 12, height: 12, count: 3 }] });
  if (!r.ok) throw new Error('bad glass');
  const glass = await createGlass(db, r.value, r.sizes);
  const project = await createProject(db, { name: 'Dish', kind: 'fused', notes: null });

  // The app is stopped just as the project's line is being written.
  const realRun = db.runAsync.bind(db);
  db.runAsync = async (sql, params) => {
    if (sql.includes('project_glass') && sql.startsWith('INSERT')) throw new Error('disk full');
    return realRun(sql, params);
  };
  await assert.rejects(takeGlass(db, project, glass, { size: { width: 12, height: 12 }, count: 2 }));
  db.runAsync = realRun;

  assert.equal((await listGlassSizes(db, glass)).find((s) => s.width === 12)?.count, 3);
  assert.equal((await listProjectGlass(db, project)).length, 0);
  // And the next one still works.
  assert.deepEqual(await takeGlass(db, project, glass, { size: { width: 12, height: 12 }, count: 1 }), { ok: true });
  assert.equal((await listGlassSizes(db, glass)).find((s) => s.width === 12)?.count, 2);
});
