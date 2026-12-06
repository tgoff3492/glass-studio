/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CATALOG, browseCatalog, catalogId, familiesFor, ownedCatalogIds } from '../domain/catalog.ts';
import { dayLabel, emptyFiringInput, firingFields, shiftDay } from '../domain/firing.ts';
import { byYear, shareMessage } from '../domain/gallery.ts';
import { emptyIdeaInput, validateIdeaInput } from '../domain/ideas.ts';
import { createFiringNote, deleteFiringNote, listFiringNotes, listKilnNotes, whatWorked } from './firingRepo.ts';
import { listGallery, piecePhotos } from './galleryRepo.ts';
import { createIdea, deleteIdea, getIdea, listIdeas, projectsFromIdea, startProjectFromIdea } from './ideasRepo.ts';
import { addProjectPhoto, createProject, deleteProject, getProject, listProjects, setGivenTo, setProjectStatus } from './projectsRepo.ts';
import { openTestDb } from './testDb.ts';
import { listWishlist, toggleWish, wishedIds } from './wishlistRepo.ts';

const firing = (o: Partial<ReturnType<typeof emptyFiringInput>> = {}) => firingFields({ ...emptyFiringInput('2026-12-05'), ...o });

// ---------- firing notes ----------

test('firing notes: newest first, and loved settings come back as "what worked"', async () => {
  const { db } = await openTestDb();
  const p = await createProject(db, { name: 'Sunflower dish', kind: 'fused', notes: null });
  const q = await createProject(db, { name: 'Owl', kind: 'fused', notes: null });
  await createFiringNote(db, p, firing({ fired_on: '2026-11-01', settings: 'Program 3, 1465°F', result: 'loved' }));
  await createFiringNote(db, q, firing({ fired_on: '2026-11-20', settings: 'program 3, 1465°F ', result: 'loved' }));
  await createFiringNote(db, q, firing({ fired_on: '2026-11-21', settings: 'Hotter, 1500°F', result: 'redo' }));
  await createFiringNote(db, q, firing({ fired_on: '2026-11-22', process: 'slump', settings: '1225°F', result: 'loved' }));

  assert.deepEqual((await listFiringNotes(db, q)).map((n) => n.fired_on), ['2026-11-22', '2026-11-21', '2026-11-20']);
  const worked = await whatWorked(db, 'full_fuse');
  assert.equal(worked.length, 1, 'the same settings twice are offered once, and a redo is never offered');
  assert.equal(worked[0].project_name, 'Owl');
  assert.equal((await whatWorked(db, 'slump'))[0].settings, '1225°F');

  const loved = await listKilnNotes(db, { result: 'loved' });
  assert.equal(loved.length, 3);
  assert.equal(loved[0].project_name, 'Owl');
  assert.equal((await listKilnNotes(db, { process: 'slump' })).length, 1);
});

test('firing input: blanks become empty, and the day buttons and labels read naturally', () => {
  const f = firingFields({ ...emptyFiringInput('2026-12-05'), settings: '   ', result_notes: ' cracked edge ' });
  assert.equal(f.settings, null);
  assert.equal(f.result_notes, 'cracked edge');
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(dayLabel('2026-12-05', '2026-12-05'), 'Today');
  assert.equal(dayLabel('2026-12-04', '2026-12-05'), 'Yesterday');
  assert.match(dayLabel('2025-06-01', '2026-12-05'), /2025/);
});

test('deleting a firing note or its project hands back the photos to delete', async () => {
  const { db } = await openTestDb();
  const p = await createProject(db, { name: 'Tile', kind: 'fused', notes: null });
  const n = await createFiringNote(db, p, firing({ before_photo_uri: 'photos/a.jpg', after_photo_uri: 'photos/b.jpg' }));
  assert.deepEqual(await deleteFiringNote(db, n), ['photos/a.jpg', 'photos/b.jpg']);
  await createFiringNote(db, p, firing({ after_photo_uri: 'photos/c.jpg' }));
  const files = await deleteProject(db, p, false);
  assert.ok(files.includes('photos/c.jpg'));
  assert.equal((await listKilnNotes(db)).length, 0);
});

// ---------- gallery ----------

test('the gallery is finished pieces, newest first, shown by their newest photo', async () => {
  const { db } = await openTestDb();
  const old = await createProject(db, { name: 'Old bowl', kind: 'fused', notes: null }, { finished: true });
  await db.runAsync("UPDATE projects SET finished_on = '2025-05-01' WHERE id = ?", [old]);
  const p = await createProject(db, { name: 'Sunflower', kind: 'fused', notes: null });
  await createProject(db, { name: 'Still cutting', kind: 'stained', notes: null });
  await db.runAsync("UPDATE projects SET pattern_photo_uri = 'photos/pattern.jpg' WHERE id = ?", [p]);
  assert.equal((await listGallery(db)).length, 1, 'only finished pieces');

  await setProjectStatus(db, p, 'done');
  await addProjectPhoto(db, p, 'photos/progress.jpg');
  await db.runAsync("UPDATE photos SET created_at = '2026-12-01T10:00:00Z'", []);
  await createFiringNote(db, p, firing({ fired_on: '2026-12-03', after_photo_uri: 'photos/fired.jpg' }));
  await setGivenTo(db, p, '  Sarah ');

  const pieces = await listGallery(db);
  assert.deepEqual(pieces.map((x) => x.name), ['Sunflower', 'Old bowl']);
  assert.equal(pieces[0].cover_uri, 'photos/fired.jpg');
  assert.equal(pieces[0].given_to, 'Sarah');
  assert.equal(pieces[1].cover_uri, null);
  assert.deepEqual(await piecePhotos(db, p), ['photos/fired.jpg', 'photos/progress.jpg']);
  assert.equal((await listProjects(db, { show: 'done' })).find((x) => x.id === p)?.cover_uri, 'photos/fired.jpg');

  const years = byYear(pieces);
  assert.deepEqual(years.map((y) => y.year), [new Date().getFullYear().toString(), '2025']);
  await setGivenTo(db, p, '');
  assert.equal((await getProject(db, p))?.given_to, null);
});

test('a piece added after the fact goes straight to Done', async () => {
  const { db } = await openTestDb();
  const id = await createProject(db, { name: 'Wedding platter', kind: 'fused', notes: null }, { finished: true });
  const p = await getProject(db, id);
  assert.equal(p?.status, 'done');
  assert.ok(p?.finished_on);
  assert.equal(shareMessage('Platter', 'Mom'), 'Platter, made for Mom');
  assert.equal(shareMessage('Platter', null), 'Platter');
  assert.deepEqual(byYear([{ finished_on: null }, { finished_on: '2024-01-01' }]).map((y) => y.year), ['2024', 'Undated']);
});

// ---------- ideas ----------

test('ideas: a photo or a name is enough; a project started from one links back and keeps its own photo', async () => {
  const { db } = await openTestDb();
  assert.equal(validateIdeaInput(emptyIdeaInput(), '2026-12-05').ok, false);
  const photoOnly = validateIdeaInput({ ...emptyIdeaInput(true), photo_uri: 'photos/owl.jpg' }, '2026-12-05');
  assert.ok(photoOnly.ok && photoOnly.value.title === 'Pattern from 2026-12-05');

  const id = await createIdea(db, { title: 'Owl', is_pattern: 1, photo_uri: 'photos/owl.jpg', source: 'Class at the guild', notes: 'Use streaky brown' });
  await createIdea(db, { title: 'Blue wave', is_pattern: 0, photo_uri: null, source: null, notes: null });
  assert.equal((await listIdeas(db, 'patterns')).length, 1);
  assert.equal((await listIdeas(db)).length, 2);

  const idea = (await getIdea(db, id))!;
  const p = await startProjectFromIdea(db, idea, 'stained', 'photos/owl-copy.jpg');
  const project = await getProject(db, p);
  assert.equal(project?.name, 'Owl');
  assert.equal(project?.pattern_photo_uri, 'photos/owl-copy.jpg');
  assert.match(project?.notes ?? '', /streaky brown[\s\S]*From: Class at the guild/);
  assert.equal((await projectsFromIdea(db, id))[0].id, p);
  assert.equal((await listIdeas(db, 'patterns'))[0].made_count, 1);

  assert.equal(await deleteIdea(db, id), 'photos/owl.jpg');
  assert.equal((await getProject(db, p))?.idea_id, null, 'the project stays, unlinked');
  assert.equal((await getProject(db, p))?.pattern_photo_uri, 'photos/owl-copy.jpg');
});

// ---------- catalog and wish list ----------

test('browsing the catalog by maker and colour, and knowing what she already has', () => {
  const blues = browseCatalog('Bullseye', 'blue');
  assert.ok(blues.length > 5);
  assert.ok(blues.every((g) => g.maker === 'Bullseye' && g.colorFamily === 'blue'));
  assert.ok(browseCatalog('Oceanside').every((g) => g.coe === 96));
  assert.ok(browseCatalog('Bullseye', null, 'cobalt').some((g) => /cobalt/i.test(g.name)));
  assert.deepEqual(familiesFor('Bullseye', ['purple', 'nope', 'blue']), ['purple', 'blue']);

  const owned = ownedCatalogIds([
    { manufacturer: 'Bullseye', product_code: '0100-0030' },
    { manufacturer: null, product_code: '0113' },
    { manufacturer: 'Oceanside', product_code: null },
  ]);
  assert.ok(owned.has('Bullseye:0100'));
  assert.ok(!owned.has('Bullseye:0113'), 'with no maker, a code could be either catalog');
});

test('hearting a glass adds it to the wish list once; hearting again takes it off', async () => {
  const { db } = await openTestDb();
  const g = CATALOG[3];
  assert.equal(await toggleWish(db, g), true);
  assert.ok((await wishedIds(db)).has(catalogId(g)));
  assert.equal((await listWishlist(db))[0].name, g.name);
  assert.equal(await toggleWish(db, g), false);
  assert.equal((await listWishlist(db)).length, 0);
});
