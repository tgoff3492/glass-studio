import assert from 'node:assert/strict';
import { test } from 'node:test';

import { emptyGlassInput, validateGlassInput } from '../domain/glass.ts';
import { changeGlassSize, createGlass, deleteGlass, getGlass, listGlassSizes, setGlassQuantity } from './glassRepo.ts';
import { createProject, listProjectGlass, takeGlass } from './projectsRepo.ts';
import { setSetting } from './settingsRepo.ts';
import {
  applyIncoming,
  deviceId,
  forgetSyncAfterRestore,
  markSent,
  nextOutgoing,
  pendingCount,
  prepareForAccount,
  referencedPhotos,
  resumeChangeTracking,
  SYNC_TABLES,
  type SyncDoc,
} from './syncRepo.ts';
import { openTestDb } from './testDb.ts';

type Db = Awaited<ReturnType<typeof openTestDb>>['db'];

/** A stand-in for Firestore: documents in arrival order, newest write wins. */
class FakeCloud {
  log: SyncDoc[] = [];
  push(docs: SyncDoc[]) {
    this.log.push(...docs.map((d) => structuredClone(d)));
  }
  since(n: number) {
    return this.log.slice(n);
  }
}

async function device(name: string) {
  const { db, raw } = await openTestDb();
  await prepareForAccount(db, 'kathryn');
  return { db, raw, id: await deviceId(db), name, seen: 0 };
}

async function push(d: Awaited<ReturnType<typeof device>>, cloud: FakeCloud) {
  for (;;) {
    const out = await nextOutgoing(d.db, d.id);
    if (out.sent.length === 0) return;
    cloud.push(out.docs);
    await markSent(d.db, out.sent);
  }
}

async function pull(d: Awaited<ReturnType<typeof device>>, cloud: FakeCloud) {
  const docs = cloud.since(d.seen);
  d.seen = cloud.log.length;
  return applyIncoming(d.db, docs, d.id);
}

async function sheet(db: Db, color: string, count = 2) {
  const r = validateGlassInput({ ...emptyGlassInput('sheet'), color_name: color, coe: 90, sizes: [{ width: 12, height: 12, count }] });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return createGlass(db, r.value, r.sizes);
}

/** Everything that syncs, minus timestamps, so two devices can be compared. */
async function snapshot(db: Db) {
  const out: Record<string, unknown[]> = {};
  for (const t of SYNC_TABLES) {
    const rows = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t} ORDER BY 1`, []);
    out[t] = rows.map((r) => ({ ...r }));
  }
  out.settings = (out.settings as { key: string }[]).filter((s) => s.key === 'hourly_rate_cents' || s.key === 'markup_percent');
  return out;
}

test('every change is noted for sending; changes that arrive are not sent back', async () => {
  const a = await device('iPhone');
  const id = await sheet(a.db, 'Cobalt');
  assert.ok((await pendingCount(a.db)) >= 2); // the glass and its size
  await setSetting(a.db, 'welcome_seen', 'x'); // per-device setting: not synced
  const out = await nextOutgoing(a.db, a.id);
  assert.ok(out.docs.some((d) => d.table === 'glass_items' && d.id === id));
  assert.ok(!out.docs.some((d) => d.table === 'settings'));

  const b = await device('iPad');
  await applyIncoming(b.db, out.docs, b.id);
  assert.equal((await getGlass(b.db, id))?.color_name, 'Cobalt');
  assert.equal(await pendingCount(b.db), 0);
});

test('two devices end up the same: glass, sizes, projects and pricing', async () => {
  const cloud = new FakeCloud();
  const a = await device('iPhone');
  const b = await device('iPad');
  const cobalt = await sheet(a.db, 'Cobalt', 3);
  const p = await createProject(a.db, { name: 'Panel', kind: 'stained', notes: null });
  assert.ok((await takeGlass(a.db, p, cobalt, { size: { width: 12, height: 12 }, count: 1 })).ok);
  await setSetting(a.db, 'hourly_rate_cents', '2000');
  await push(a, cloud);
  await pull(b, cloud);
  assert.deepEqual(await snapshot(b.db), await snapshot(a.db));

  // And back the other way: the iPad uses another sheet.
  await changeGlassSize(b.db, cobalt, 12, 12, -1);
  await push(b, cloud);
  await pull(a, cloud);
  assert.equal((await listGlassSizes(a.db, cobalt))[0].count, 1);
  assert.deepEqual(await snapshot(a.db), await snapshot(b.db));
});

test('deletes reach the other device', async () => {
  const cloud = new FakeCloud();
  const a = await device('iPhone');
  const b = await device('iPad');
  const id = await sheet(a.db, 'Amber');
  await push(a, cloud);
  await pull(b, cloud);
  assert.ok(await getGlass(b.db, id));
  assert.ok((await deleteGlass(a.db, id)).deleted);
  await push(a, cloud);
  await pull(b, cloud);
  assert.equal(await getGlass(b.db, id), null);
  assert.deepEqual(await listGlassSizes(b.db, id), []);
});

test('a change not yet sent is kept, then wins when it goes up', async () => {
  const cloud = new FakeCloud();
  const a = await device('iPhone');
  const b = await device('iPad');
  const r = validateGlassInput({ ...emptyGlassInput('frit'), color_name: 'Clear', coe: 90, quantity: '16', unit: 'oz' });
  if (!r.ok) throw new Error();
  const id = await createGlass(a.db, r.value);
  await push(a, cloud);
  await pull(b, cloud);

  await setGlassQuantity(a.db, id, 10); // iPhone, sent first
  await setGlassQuantity(b.db, id, 4); // iPad, offline
  await push(a, cloud);
  await pull(b, cloud); // the iPad keeps its own unsent 4
  assert.equal((await getGlass(b.db, id))?.quantity, 4);
  await push(b, cloud);
  await pull(a, cloud);
  assert.equal((await getGlass(a.db, id))?.quantity, 4);
});

test('a line that arrives before its glass goes in once the glass does', async () => {
  const a = await device('iPhone');
  const b = await device('iPad');
  const id = await sheet(a.db, 'Ruby', 2);
  const p = await createProject(a.db, { name: 'Lamp', kind: 'stained', notes: null });
  await takeGlass(a.db, p, id, { size: { width: 12, height: 12 }, count: 1 });
  const { docs } = await nextOutgoing(a.db, a.id);
  const lines = docs.filter((d) => d.table === 'project_glass');
  const rest = docs.filter((d) => d.table !== 'project_glass' && d.table !== 'glass_items');
  const glass = docs.filter((d) => d.table === 'glass_items');

  const first = await applyIncoming(b.db, [...lines, ...rest.filter((d) => d.table === 'projects')], b.id);
  assert.equal(first.failed, 1);
  await applyIncoming(b.db, [...glass, ...rest], b.id);
  assert.equal((await listProjectGlass(b.db, p)).length, 1);
});

test('signing in the first time sends what was already here; columns from a newer app are ignored', async () => {
  const { db } = await openTestDb();
  await sheet(db, 'Teal');
  await db.runAsync('DELETE FROM sync_outbox', []); // as if made before sync existed
  assert.equal(await pendingCount(db), 0);
  assert.equal(await prepareForAccount(db, 'kathryn'), true);
  assert.ok((await pendingCount(db)) >= 2);
  assert.equal(await prepareForAccount(db, 'kathryn'), false);

  const b = await device('iPad');
  const doc: SyncDoc = {
    table: 'glass_items',
    id: 'g-new',
    device: 'someone-else',
    data: { id: 'g-new', kind: 'sheet', color_name: 'Lime', quantity: 1, unit: 'sheet', created_at: 'x', updated_at: 'x', sparkle_level: 9 },
  };
  assert.equal((await applyIncoming(b.db, [doc], b.id)).applied, 1);
  assert.equal((await getGlass(b.db, 'g-new'))?.color_name, 'Lime');
});

test('photos are listed by file name; web-preview images are not synced', async () => {
  const a = await device('iPhone');
  const r = validateGlassInput({ ...emptyGlassInput('sheet'), color_name: 'Rose', coe: 96, quantity: '1', photo_uri: 'photos/abc.jpg' });
  if (!r.ok) throw new Error();
  await createGlass(a.db, r.value);
  const r2 = validateGlassInput({ ...emptyGlassInput('sheet'), color_name: 'Web', coe: 96, quantity: '1', photo_uri: 'data:image/png;base64,AAAA' });
  if (!r2.ok) throw new Error();
  const webId = await createGlass(a.db, r2.value);
  assert.deepEqual(await referencedPhotos(a.db), ['abc.jpg']);
  const { docs } = await nextOutgoing(a.db, a.id);
  assert.equal(docs.find((d) => d.id === webId)?.data?.photo_uri, null);
});

test('change tracking comes back on at launch if the app closed while changes were going in', async () => {
  const a = await device('iPhone');
  await push(a, new FakeCloud());
  // The app was closed in the middle of applying changes from the other device.
  await a.db.runAsync("UPDATE sync_state SET value = '1' WHERE key = 'applying'", []);
  await sheet(a.db, 'Amber');
  assert.equal(await pendingCount(a.db), 0, 'while paused, her changes are not recorded');

  await resumeChangeTracking(a.db); // what every launch now does
  await sheet(a.db, 'Coral');
  assert.ok((await pendingCount(a.db)) >= 1);
});

test('restoring the iPad\'s backup on the iPhone keeps both devices in step', async () => {
  const cloud = new FakeCloud();
  const a = await device('iPhone');
  const b = await device('iPad');
  const glass = await sheet(b.db, 'Violet', 3);
  await push(b, cloud);
  await pull(a, cloud);

  // A restore copies the iPad's whole database, sync bookkeeping and all, over the iPhone's.
  const ipadState = await b.db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM sync_state', []);
  for (const r of ipadState) {
    await a.db.runAsync('INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [r.key, r.value]);
  }
  await a.db.runAsync('DELETE FROM sync_outbox', []);
  assert.equal(await deviceId(a.db), b.id, 'without the fix the iPhone would now ignore the iPad');

  await forgetSyncAfterRestore(a.db);
  assert.equal(await prepareForAccount(a.db, 'kathryn'), true);
  a.id = await deviceId(a.db);
  assert.notEqual(a.id, b.id);
  assert.ok((await pendingCount(a.db)) >= 2, 'what was restored goes up');

  // The restore goes up, then both directions work again.
  await push(a, cloud);
  await pull(b, cloud);
  await setGlassQuantity(b.db, glass, 1);
  await push(b, cloud);
  await pull(a, cloud);
  assert.equal((await getGlass(a.db, glass))?.quantity, 1, 'the iPhone takes the iPad\'s change');
  await setGlassQuantity(a.db, glass, 2);
  await push(a, cloud);
  await pull(b, cloud);
  assert.equal((await getGlass(b.db, glass))?.quantity, 2, 'and the iPad takes the iPhone\'s');
});

test("an edit made while the other device's changes are going in still syncs", async () => {
  const cloud = new FakeCloud();
  const a = await device('iPad');
  const b = await device('iPhone');
  const red = await sheet(a.db, 'Red');
  await push(a, cloud);
  await pull(b, cloud);
  await sheet(a.db, 'Blue');
  await push(a, cloud);

  // While the iPhone takes in Blue, she changes Red on the iPhone.
  const realRun = b.db.runAsync.bind(b.db);
  let edited = false;
  b.db.runAsync = async (sql, params) => {
    const r = await realRun(sql, params);
    if (!edited && sql.startsWith('INSERT INTO glass_items')) {
      edited = true;
      await setGlassQuantity(b.db, red, 7);
    }
    return r;
  };
  await pull(b, cloud);
  b.db.runAsync = realRun;
  assert.ok(edited);

  // Her Red edit waits to go out, and Blue isn't echoed back.
  const out = await nextOutgoing(b.db, b.id);
  assert.deepEqual(
    out.docs.map((d) => d.table + ':' + (d.data as { color_name?: string } | null)?.color_name),
    ['glass_items:Red'],
  );
  await push(b, cloud);
  await pull(a, cloud);
  assert.equal((await getGlass(a.db, red))?.quantity, 7);
});

test('a project deleted on the other device does not send its glass lines back', async () => {
  const cloud = new FakeCloud();
  const a = await device('iPad');
  const b = await device('iPhone');
  const g = await sheet(a.db, 'Amber', 4);
  const p = await createProject(a.db, { name: 'Bowl', kind: 'fused', notes: null });
  await takeGlass(a.db, p, g, { size: { width: 12, height: 12 }, count: 1 });
  await push(a, cloud);
  await pull(b, cloud);
  assert.equal((await listProjectGlass(b.db, p)).length, 1);

  // Only the project's delete arrives; the iPhone's database removes its lines with it.
  cloud.push([{ table: 'projects', id: p, data: null, device: a.id }]);
  await pull(b, cloud);
  assert.equal((await listProjectGlass(b.db, p)).length, 0);
  assert.equal(await pendingCount(b.db), 0);
});

test('firing notes, ideas and the wish list sync; hearting the same glass on both devices is one entry', async () => {
  const { addWish } = await import('./wishlistRepo.ts');
  const { createIdea } = await import('./ideasRepo.ts');
  const { createFiringNote } = await import('./firingRepo.ts');
  const { CATALOG } = await import('../domain/catalog.ts');
  const cloud = new FakeCloud();
  const a = await device('iPhone');
  const b = await device('iPad');
  const idea = await createIdea(a.db, { title: 'Owl', is_pattern: 1, photo_uri: 'photos/owl.jpg', source: null, notes: null });
  const p = await createProject(a.db, { name: 'Owl dish', kind: 'fused', notes: null });
  await a.db.runAsync('UPDATE projects SET idea_id = ? WHERE id = ?', [idea, p]);
  await createFiringNote(a.db, p, {
    fired_on: '2026-12-05', process: 'full_fuse', settings: '1490°F, 10 min', result: 'loved', result_notes: null,
    before_photo_uri: 'photos/before.jpg', after_photo_uri: 'photos/after.jpg',
  });
  await addWish(a.db, CATALOG[0]);
  await addWish(b.db, CATALOG[0]);
  await push(a, cloud);
  await push(b, cloud);
  await pull(b, cloud);
  await pull(a, cloud);
  const bSnap = await snapshot(b.db);
  assert.deepEqual(bSnap, await snapshot(a.db));
  assert.equal((bSnap.firing_notes as unknown[]).length, 1);
  assert.equal((bSnap.ideas as unknown[]).length, 1);
  assert.equal((bSnap.wishlist as unknown[]).length, 1);
  assert.equal(await b.db.getFirstAsync('SELECT * FROM sync_retry'), null);
  const photos = await referencedPhotos(b.db);
  for (const name of ['owl.jpg', 'before.jpg', 'after.jpg']) assert.ok(photos.includes(name), name);
});
