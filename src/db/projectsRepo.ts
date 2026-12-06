import { formatQuantity } from '../domain/glass.ts';
import { benchMinutes, statusChange, statusForKind, type ProjectFields } from '../domain/projects.ts';
import { normalizeSize, sizeLabel } from '../domain/sizes.ts';
import { atomically } from './atomic.ts';
import { COVER_SQL } from './galleryRepo.ts';
import { changeGlassSize, getGlass, listGlassSizes, setGlassQuantity, type QueryDb } from './glassRepo.ts';
import { newId, nowIso } from './ids.ts';
import { getSupply, setSupplyQuantity } from './suppliesRepo.ts';
import type { Coe, GlassItem, GlassKind, Photo, Project, ProjectGlass, ProjectKind, ProjectStatus, ProjectSupply, QuantityUnit, SupplyCategory } from './types.ts';

type Bind = string | number | null;

const today = () => nowIso().slice(0, 10);

// ---------- projects ----------

export type ProjectListItem = Project & { cover_uri: string | null; glass_count: number };

export type ProjectFilter = { show?: 'active' | 'done' | 'all'; kind?: ProjectKind | null; search?: string };

export async function listProjects(db: QueryDb, filter: ProjectFilter = {}): Promise<ProjectListItem[]> {
  const where: string[] = [];
  const params: Bind[] = [];
  if (filter.show === 'active') where.push("p.status != 'done'");
  if (filter.show === 'done') where.push("p.status = 'done'");
  if (filter.kind) {
    where.push('p.kind = ?');
    params.push(filter.kind);
  }
  const search = filter.search?.trim();
  if (search) {
    for (const word of search.split(/\s+/)) {
      where.push("(p.name LIKE ? ESCAPE '\\' OR p.notes LIKE ? ESCAPE '\\')");
      const like = `%${word.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      params.push(like, like);
    }
  }
  return db.getAllAsync<ProjectListItem>(
    `SELECT p.*,
       ${COVER_SQL} AS cover_uri,
       (SELECT COUNT(*) FROM project_glass WHERE project_id = p.id) AS glass_count
     FROM projects p` +
      (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
      ` ORDER BY CASE WHEN p.status = 'done' THEN 1 ELSE 0 END, p.updated_at DESC`,
    params,
  );
}

export function getProject(db: QueryDb, id: string): Promise<Project | null> {
  return db.getFirstAsync<Project>('SELECT * FROM projects WHERE id = ?', [id]);
}

export type NewProjectExtras = {
  /** A piece she already made, added straight to the gallery as Done. */
  finished?: boolean;
  /** The idea or pattern it starts from. */
  ideaId?: string | null;
  patternPhoto?: string | null;
};

export async function createProject(db: QueryDb, fields: ProjectFields, extras: NewProjectExtras = {}): Promise<string> {
  const id = newId();
  const now = nowIso();
  const done = extras.finished === true;
  await db.runAsync(
    `INSERT INTO projects (id, name, kind, status, minutes_spent, notes, idea_id, pattern_photo_uri, started_on, finished_on, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
    [id, fields.name, fields.kind, done ? 'done' : 'idea', fields.notes, extras.ideaId ?? null, extras.patternPhoto ?? null,
      done ? today() : null, done ? today() : null, now, now],
  );
  return id;
}

/** Who a finished piece went to. Blank clears it. */
export async function setGivenTo(db: QueryDb, id: string, givenTo: string): Promise<void> {
  await db.runAsync('UPDATE projects SET given_to = ?, updated_at = ? WHERE id = ?', [givenTo.trim() || null, nowIso(), id]);
}

/** The day she finished it, for pieces added after the fact. YYYY-MM-DD. */
export async function setFinishedOn(db: QueryDb, id: string, day: string): Promise<void> {
  await db.runAsync("UPDATE projects SET finished_on = ?, updated_at = ? WHERE id = ? AND status = 'done'", [day, nowIso(), id]);
}

export async function updateProject(db: QueryDb, id: string, fields: ProjectFields): Promise<void> {
  const p = await getProject(db, id);
  if (!p) return;
  await db.runAsync('UPDATE projects SET name = ?, kind = ?, notes = ?, status = ?, updated_at = ? WHERE id = ?', [
    fields.name,
    fields.kind,
    fields.notes,
    statusForKind(fields.kind, p.status),
    nowIso(),
    id,
  ]);
}

export async function setProjectStatus(db: QueryDb, id: string, status: ProjectStatus): Promise<void> {
  const p = await getProject(db, id);
  if (!p) return;
  const next = statusChange(p, statusForKind(p.kind, status), today());
  await db.runAsync('UPDATE projects SET status = ?, started_on = ?, finished_on = ?, updated_at = ? WHERE id = ?', [
    next.status,
    next.started_on,
    next.finished_on,
    nowIso(),
    id,
  ]);
}

// ---------- bench timer ----------

/** Starts the bench timer. It keeps counting if the app is closed. */
export async function startTimer(db: QueryDb, id: string): Promise<void> {
  await db.runAsync('UPDATE projects SET timer_started_at = ?, updated_at = ? WHERE id = ? AND timer_started_at IS NULL', [nowIso(), nowIso(), id]);
}

/** Stops the timer and adds the time to the project. */
export async function stopTimer(db: QueryDb, id: string): Promise<void> {
  const p = await getProject(db, id);
  if (!p || !p.timer_started_at) return;
  await db.runAsync('UPDATE projects SET minutes_spent = ?, timer_started_at = NULL, updated_at = ? WHERE id = ?', [
    benchMinutes(p, new Date()),
    nowIso(),
    id,
  ]);
}

/** For time she forgot to start the timer for, or a timer left running overnight. Never below zero. */
export async function adjustMinutes(db: QueryDb, id: string, delta: number): Promise<void> {
  await db.runAsync('UPDATE projects SET minutes_spent = MAX(0, minutes_spent + ?), updated_at = ? WHERE id = ?', [Math.round(delta), nowIso(), id]);
}

export async function setPatternPhoto(db: QueryDb, id: string, uri: string | null): Promise<void> {
  await db.runAsync('UPDATE projects SET pattern_photo_uri = ?, updated_at = ? WHERE id = ?', [uri, nowIso(), id]);
}

// ---------- glass used ----------

export type ProjectGlassLine = ProjectGlass & {
  cost_per_unit_cents: number | null;
  color_name: string;
  manufacturer: string | null;
  coe: Coe | null;
  photo_uri: string | null;
  color_family: string | null;
  kind: GlassKind;
};

export function listProjectGlass(db: QueryDb, projectId: string): Promise<ProjectGlassLine[]> {
  return db.getAllAsync<ProjectGlassLine>(
    `SELECT pg.*, g.color_name, g.manufacturer, g.coe, g.photo_uri, g.color_family, g.kind, g.cost_per_unit_cents
     FROM project_glass pg JOIN glass_items g ON g.id = pg.glass_item_id
     WHERE pg.project_id = ? ORDER BY g.color_name COLLATE NOCASE, pg.width_in DESC`,
    [projectId],
  );
}

/** "2 × 6×12" or "8 oz". */
export function describeUse(line: Pick<ProjectGlass, 'quantity' | 'unit' | 'width_in' | 'height_in'> & { partial?: 0 | 1 }): string {
  if (line.partial && line.width_in !== null && line.height_in !== null) return `Part of a ${sizeLabel(line.width_in, line.height_in)}`;
  if (line.width_in !== null && line.height_in !== null) return `${line.quantity} × ${sizeLabel(line.width_in, line.height_in)}`;
  return formatQuantity(line.quantity, line.unit);
}

export type UseAmount = { size: { width: number; height: number }; count: number } | { quantity: number };

export type UseResult = { ok: true } | { ok: false; message: string };

/** Takes glass out of inventory for a project. Refuses to take more than she has. */
export function takeGlass(db: QueryDb, projectId: string, glassId: string, amount: UseAmount): Promise<UseResult> {
  return atomically(db, () => takeGlassSteps(db, projectId, glassId, amount));
}

async function takeGlassSteps(db: QueryDb, projectId: string, glassId: string, amount: UseAmount): Promise<UseResult> {
  const glass = await getGlass(db, glassId);
  if (!glass) return { ok: false, message: "That glass isn't in the inventory anymore." };

  if ('size' in amount) {
    const [w, h] = normalizeSize(amount.size.width, amount.size.height);
    const n = Math.round(amount.count);
    if (n <= 0) return { ok: false, message: 'Choose how many sheets.' };
    const have = (await listGlassSizes(db, glassId)).find((s) => s.width === w && s.height === h)?.count ?? 0;
    if (n > have) return { ok: false, message: `You have ${have} of ${sizeLabel(w, h)}.` };
    await changeGlassSize(db, glassId, w, h, -n);
    await addLine(db, 'project_glass', 'glass_item_id', projectId, glassId, n, 'sheet', w, h);
    return { ok: true };
  }

  const q = Math.round(amount.quantity * 100) / 100;
  if (!(q > 0)) return { ok: false, message: 'Enter how much you used.' };
  if (q > glass.quantity + 1e-9) return { ok: false, message: `You have ${formatQuantity(glass.quantity, glass.unit)}.` };
  await setGlassQuantity(db, glassId, glass.quantity - q);
  await addLine(db, 'project_glass', 'glass_item_id', projectId, glassId, q, glass.unit, null, null);
  return { ok: true };
}

/** What was left after cutting pieces from a sheet. */
export type Leftover = { kind: 'size'; width: number; height: number } | { kind: 'scrap' } | { kind: 'none' };

export type CutResult = { ok: true; leftover: string | null } | { ok: false; message: string };

/**
 * Cuts the pieces for a project out of one sheet. The sheet comes out of inventory and
 * what's left goes back as a smaller sheet, or into a scrap bin for the same glass, which
 * keeps its color and COE so it can be fused safely later.
 */
export function cutFromSheet(
  db: QueryDb,
  projectId: string,
  glassId: string,
  size: { width: number; height: number },
  leftover: Leftover,
): Promise<CutResult> {
  return atomically(db, () => cutFromSheetSteps(db, projectId, glassId, size, leftover));
}

async function cutFromSheetSteps(
  db: QueryDb,
  projectId: string,
  glassId: string,
  size: { width: number; height: number },
  leftover: Leftover,
): Promise<CutResult> {
  const glass = await getGlass(db, glassId);
  if (!glass) return { ok: false, message: "That glass isn't in the inventory anymore." };
  const [w, h] = normalizeSize(size.width, size.height);
  const have = (await listGlassSizes(db, glassId)).find((s) => s.width === w && s.height === h)?.count ?? 0;
  if (have < 1) return { ok: false, message: `You don't have a ${sizeLabel(w, h)} left.` };

  let left: [number, number] | null = null;
  if (leftover.kind === 'size') {
    left = normalizeSize(leftover.width, leftover.height);
    if (!(left[0] > 0) || left[0] * left[1] >= w * h || left[1] > h) {
      return { ok: false, message: `What's left has to be smaller than ${sizeLabel(w, h)}.` };
    }
  }

  await changeGlassSize(db, glassId, w, h, -1);
  await db.runAsync(
    "INSERT INTO project_glass (id, project_id, glass_item_id, quantity, unit, width_in, height_in, partial) VALUES (?, ?, ?, 1, 'sheet', ?, ?, 1)",
    [newId(), projectId, glassId, w, h],
  );

  if (left) {
    await changeGlassSize(db, glassId, left[0], left[1], 1);
    return { ok: true, leftover: `A ${sizeLabel(left[0], left[1])} went back with the rest.` };
  }
  if (leftover.kind === 'scrap') {
    await addToScrap(db, glass);
    return { ok: true, leftover: `The offcuts went in the scrap for ${glass.color_name}.` };
  }
  return { ok: true, leftover: null };
}

/** One more piece in the scrap bin for this glass; the bin is made the first time. */
async function addToScrap(db: QueryDb, glass: GlassItem): Promise<void> {
  const bin = await db.getFirstAsync<{ id: string; quantity: number }>(
    `SELECT id, quantity FROM glass_items WHERE kind = 'scrap' AND unit = 'piece' AND color_name = ?
       AND IFNULL(manufacturer, '') = IFNULL(?, '') AND coe IS ? ORDER BY created_at LIMIT 1`,
    [glass.color_name, glass.manufacturer, glass.coe],
  );
  if (bin) {
    await setGlassQuantity(db, bin.id, bin.quantity + 1);
    return;
  }
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO glass_items (id, kind, manufacturer, color_name, product_code, coe, glass_type, color_family, quantity, unit, notes, created_at, updated_at)
     VALUES (?, 'scrap', ?, ?, ?, ?, ?, ?, 1, 'piece', ?, ?, ?)`,
    [newId(), glass.manufacturer, glass.color_name, glass.product_code, glass.coe, glass.glass_type, glass.color_family, 'Offcuts saved from projects.', now, now],
  );
}

/**
 * Puts glass from a project back into inventory and removes it from the project.
 * A sheet that was cut can't go back whole; its leftovers are already in inventory,
 * so only the line is removed.
 */
export function returnGlass(db: QueryDb, lineId: string): Promise<void> {
  return atomically(db, () => returnGlassSteps(db, lineId));
}

async function returnGlassSteps(db: QueryDb, lineId: string): Promise<void> {
  const line = await db.getFirstAsync<ProjectGlass>('SELECT * FROM project_glass WHERE id = ?', [lineId]);
  if (!line) return;
  if (line.partial) {
    // Nothing to put back.
  } else if (line.width_in !== null && line.height_in !== null) {
    await changeGlassSize(db, line.glass_item_id, line.width_in, line.height_in, line.quantity);
  } else {
    const glass = await getGlass(db, line.glass_item_id);
    if (glass) await setGlassQuantity(db, glass.id, glass.quantity + line.quantity);
  }
  await db.runAsync('DELETE FROM project_glass WHERE id = ?', [lineId]);
}

// ---------- supplies used ----------

export type ProjectSupplyLine = ProjectSupply & {
  cost_per_unit_cents: number | null;
  name: string;
  size: string | null;
  category: SupplyCategory;
  photo_uri: string | null;
};

export function listProjectSupplies(db: QueryDb, projectId: string): Promise<ProjectSupplyLine[]> {
  return db.getAllAsync<ProjectSupplyLine>(
    `SELECT ps.*, s.name, s.size, s.category, s.photo_uri, s.cost_per_unit_cents
     FROM project_supplies ps JOIN supplies s ON s.id = ps.supply_id
     WHERE ps.project_id = ? ORDER BY s.name COLLATE NOCASE`,
    [projectId],
  );
}

export function takeSupply(db: QueryDb, projectId: string, supplyId: string, quantity: number): Promise<UseResult> {
  return atomically(db, () => takeSupplySteps(db, projectId, supplyId, quantity));
}

async function takeSupplySteps(db: QueryDb, projectId: string, supplyId: string, quantity: number): Promise<UseResult> {
  const supply = await getSupply(db, supplyId);
  if (!supply) return { ok: false, message: "That supply isn't in the inventory anymore." };
  const q = Math.round(quantity * 100) / 100;
  if (!(q > 0)) return { ok: false, message: 'Enter how much you used.' };
  if (q > supply.quantity + 1e-9) return { ok: false, message: `You have ${formatQuantity(supply.quantity, supply.unit)}.` };
  await setSupplyQuantity(db, supplyId, supply.quantity - q);
  await addLine(db, 'project_supplies', 'supply_id', projectId, supplyId, q, supply.unit, null, null);
  return { ok: true };
}

export function returnSupply(db: QueryDb, lineId: string): Promise<void> {
  return atomically(db, () => returnSupplySteps(db, lineId));
}

async function returnSupplySteps(db: QueryDb, lineId: string): Promise<void> {
  const line = await db.getFirstAsync<ProjectSupply>('SELECT * FROM project_supplies WHERE id = ?', [lineId]);
  if (!line) return;
  const supply = await getSupply(db, line.supply_id);
  if (supply) await setSupplyQuantity(db, supply.id, supply.quantity + line.quantity);
  await db.runAsync('DELETE FROM project_supplies WHERE id = ?', [lineId]);
}

/** Adds to an existing line for the same item (and size), or starts a new one. */
async function addLine(
  db: QueryDb,
  table: 'project_glass' | 'project_supplies',
  itemColumn: 'glass_item_id' | 'supply_id',
  projectId: string,
  itemId: string,
  quantity: number,
  unit: QuantityUnit,
  width: number | null,
  height: number | null,
): Promise<void> {
  const sized = table === 'project_glass';
  const existing = await db.getFirstAsync<{ id: string }>(
    // A cut sheet stays its own line, so whole sheets never merge into it.
    `SELECT id FROM ${table} WHERE project_id = ? AND ${itemColumn} = ?` + (sized ? ' AND width_in IS ? AND height_in IS ? AND partial = 0' : ''),
    sized ? [projectId, itemId, width, height] : [projectId, itemId],
  );
  if (existing) {
    await db.runAsync(`UPDATE ${table} SET quantity = ROUND(quantity + ?, 2) WHERE id = ?`, [quantity, existing.id]);
  } else if (sized) {
    await db.runAsync(
      'INSERT INTO project_glass (id, project_id, glass_item_id, quantity, unit, width_in, height_in) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [newId(), projectId, itemId, quantity, unit, width, height],
    );
  } else {
    await db.runAsync('INSERT INTO project_supplies (id, project_id, supply_id, quantity, unit) VALUES (?, ?, ?, ?, ?)', [
      newId(),
      projectId,
      itemId,
      quantity,
      unit,
    ]);
  }
  await db.runAsync('UPDATE projects SET updated_at = ? WHERE id = ?', [nowIso(), projectId]);
}

// ---------- photos ----------

export async function addProjectPhoto(db: QueryDb, projectId: string, uri: string, caption: string | null = null): Promise<string> {
  const id = newId();
  await db.runAsync("INSERT INTO photos (id, owner_type, owner_id, uri, caption, created_at) VALUES (?, 'project', ?, ?, ?, ?)", [
    id,
    projectId,
    uri,
    caption,
    nowIso(),
  ]);
  await db.runAsync('UPDATE projects SET updated_at = ? WHERE id = ?', [nowIso(), projectId]);
  return id;
}

export function listProjectPhotos(db: QueryDb, projectId: string): Promise<Photo[]> {
  return db.getAllAsync<Photo>("SELECT * FROM photos WHERE owner_type = 'project' AND owner_id = ? ORDER BY created_at ASC", [projectId]);
}

/** Removes a progress photo and returns its file so the caller can delete it. */
export async function deleteProjectPhoto(db: QueryDb, photoId: string): Promise<string | null> {
  const p = await db.getFirstAsync<Photo>('SELECT * FROM photos WHERE id = ?', [photoId]);
  await db.runAsync('DELETE FROM photos WHERE id = ?', [photoId]);
  return p?.uri ?? null;
}

// ---------- delete ----------

/**
 * Deletes a project. With `returnMaterials`, glass and supplies it used go back
 * into inventory first; otherwise they stay used. Returns photo files to delete.
 */
export function deleteProject(db: QueryDb, id: string, returnMaterials: boolean): Promise<string[]> {
  return atomically(db, () => deleteProjectSteps(db, id, returnMaterials));
}

async function deleteProjectSteps(db: QueryDb, id: string, returnMaterials: boolean): Promise<string[]> {
  if (returnMaterials) {
    for (const line of await db.getAllAsync<{ id: string }>('SELECT id FROM project_glass WHERE project_id = ?', [id])) {
      await returnGlassSteps(db, line.id);
    }
    for (const line of await db.getAllAsync<{ id: string }>('SELECT id FROM project_supplies WHERE project_id = ?', [id])) {
      await returnSupplySteps(db, line.id);
    }
  }
  const project = await getProject(db, id);
  const photos = await listProjectPhotos(db, id);
  const firings = await db.getAllAsync<{ before_photo_uri: string | null; after_photo_uri: string | null }>(
    'SELECT before_photo_uri, after_photo_uri FROM firing_notes WHERE project_id = ?',
    [id],
  );
  await db.runAsync('DELETE FROM firing_notes WHERE project_id = ?', [id]);
  await db.runAsync('DELETE FROM project_glass WHERE project_id = ?', [id]);
  await db.runAsync('DELETE FROM project_supplies WHERE project_id = ?', [id]);
  await db.runAsync("DELETE FROM photos WHERE owner_type = 'project' AND owner_id = ?", [id]);
  // Firings stay in the kiln log; only their link to this piece goes.
  await db.runAsync('DELETE FROM firing_projects WHERE project_id = ?', [id]);
  await db.runAsync('DELETE FROM projects WHERE id = ?', [id]);
  const firingPhotos = firings.flatMap((f) => [f.before_photo_uri, f.after_photo_uri]).filter((u): u is string => Boolean(u));
  return [...photos.map((p) => p.uri), ...firingPhotos, ...(project?.pattern_photo_uri ? [project.pattern_photo_uri] : [])];
}

/** Projects that use a glass, for its page. */
export function projectsUsingGlass(db: QueryDb, glassId: string): Promise<{ id: string; name: string; status: ProjectStatus; kind: ProjectKind }[]> {
  return db.getAllAsync(
    `SELECT DISTINCT p.id, p.name, p.status, p.kind FROM projects p JOIN project_glass pg ON pg.project_id = p.id
     WHERE pg.glass_item_id = ? ORDER BY p.updated_at DESC`,
    [glassId],
  );
}

// ---------- make this again ----------

export type RepeatLine = {
  label: string;
  /** "2 × 12×12", "Cut from a 12×12", "4 oz". */
  need: string;
  /** "you have 5". */
  have: string;
  /** How many more pieces this line alone allows. */
  times: number;
  /** A sheet she cut from: not taken now; she cuts it when she gets there. */
  cut: boolean;
};

export type RepeatPlan = { lines: RepeatLine[]; canMake: number };

/** What it takes to make a project again, and how many more she has materials for. */
export async function planRepeat(db: QueryDb, projectId: string): Promise<RepeatPlan> {
  const lines: RepeatLine[] = [];
  for (const g of await listProjectGlass(db, projectId)) {
    const glass = await getGlass(db, g.glass_item_id);
    const label = [glass?.manufacturer, g.color_name].filter(Boolean).join(' ');
    if (g.width_in !== null && g.height_in !== null) {
      const count = (await listGlassSizes(db, g.glass_item_id)).find((s) => s.width === g.width_in && s.height === g.height_in)?.count ?? 0;
      const need = g.partial ? 1 : g.quantity;
      lines.push({
        label,
        need: g.partial ? `Cut from a ${sizeLabel(g.width_in, g.height_in)}` : `${g.quantity} × ${sizeLabel(g.width_in, g.height_in)}`,
        have: `you have ${count}`,
        times: Math.floor(count / need),
        cut: g.partial === 1,
      });
    } else {
      const have = glass?.quantity ?? 0;
      lines.push({
        label,
        need: formatQuantity(g.quantity, g.unit),
        have: `you have ${formatQuantity(have, g.unit)}`,
        times: g.quantity > 0 ? Math.floor(have / g.quantity + 1e-9) : 0,
        cut: false,
      });
    }
  }
  for (const s of await listProjectSupplies(db, projectId)) {
    const supply = await getSupply(db, s.supply_id);
    const have = supply?.quantity ?? 0;
    lines.push({
      label: s.name,
      need: formatQuantity(s.quantity, s.unit),
      have: `you have ${formatQuantity(have, s.unit)}`,
      times: s.quantity > 0 ? Math.floor(have / s.quantity + 1e-9) : 0,
      cut: false,
    });
  }
  const canMake = lines.length === 0 ? 0 : Math.min(...lines.map((l) => l.times));
  return { lines, canMake };
}

/** "Sunflower" → "Sunflower #2", and "Sunflower #2" → "Sunflower #3", counting what already exists. */
async function nextCopyName(db: QueryDb, name: string): Promise<string> {
  const base = name.replace(/\s+#\d+$/, '');
  const rows = await db.getAllAsync<{ name: string }>('SELECT name FROM projects WHERE name = ? OR name LIKE ?', [base, `${base} #%`]);
  const used = rows.map((r) => (r.name === base ? 1 : Number(r.name.slice(base.length + 2)) || 0));
  return `${base} #${Math.max(1, ...used) + 1}`;
}

export type RepeatResult = { ok: true; id: string } | { ok: false; message: string };

/**
 * Starts a new project like this one and takes the same glass and supplies out of inventory.
 * Sheets she cut from aren't taken: the new project's notes list them, and she cuts them with
 * "Use glass → Part of a sheet" when she gets there, choosing what's left.
 */
export function makeAgain(db: QueryDb, projectId: string): Promise<RepeatResult> {
  return atomically(db, () => makeAgainSteps(db, projectId));
}

async function makeAgainSteps(db: QueryDb, projectId: string): Promise<RepeatResult> {
  const project = await getProject(db, projectId);
  if (!project) return { ok: false, message: "That project isn't here anymore." };
  const plan = await planRepeat(db, projectId);
  const short = plan.lines.filter((l) => l.times < 1);
  if (short.length > 0) return { ok: false, message: `Not enough ${short.map((l) => l.label).join(', ')}.` };

  const glassLines = await listProjectGlass(db, projectId);
  const cuts = glassLines.filter((g) => g.partial && g.width_in !== null && g.height_in !== null);
  const toCut = cuts.map((g) => `• ${g.color_name}, from a ${sizeLabel(g.width_in!, g.height_in!)}`);
  const notes = [project.notes, toCut.length > 0 ? `Still to cut:\n${toCut.join('\n')}` : null].filter(Boolean).join('\n\n') || null;

  const id = await createProject(db, { name: await nextCopyName(db, project.name), kind: project.kind, notes });
  for (const g of glassLines) {
    if (g.partial) continue;
    const amount: UseAmount =
      g.width_in !== null && g.height_in !== null ? { size: { width: g.width_in, height: g.height_in }, count: g.quantity } : { quantity: g.quantity };
    const r = await takeGlassSteps(db, id, g.glass_item_id, amount);
    if (!r.ok) return undoCopy(db, id, r.message);
  }
  for (const s of await listProjectSupplies(db, projectId)) {
    const r = await takeSupplySteps(db, id, s.supply_id, s.quantity);
    if (!r.ok) return undoCopy(db, id, r.message);
  }
  return { ok: true, id };
}

/** If anything ran short partway, put back what was taken and remove the half-made copy. */
async function undoCopy(db: QueryDb, id: string, message: string): Promise<RepeatResult> {
  await deleteProjectSteps(db, id, true);
  return { ok: false, message };
}
