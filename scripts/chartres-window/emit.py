"""Turns data.json, light.json and frost.png into the TypeScript the app draws from:
src/domain/chartresWindow.ts and src/domain/frostTexture.ts. Also writes welcome.json,
the same data for the mock-up page's playable preview (preview.py).

Besides the drawing, this decides the welcome's choreography, so the app and the preview
play exactly the same: which pieces arrive together, when each arrives and from where,
and how the light shimmers once the window is whole."""
import base64, json, math, os, random, re
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'src', 'domain')
D = json.load(open(os.path.join(HERE, 'data.json')))
L = json.load(open(os.path.join(HERE, 'light.json')))
rnd = random.Random(1145)

def shade(h, f):
    c = [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    c = [min(255, int(v + (255 - v) * f)) if f > 0 else max(0, int(v * (1 + f))) for v in c]
    return '#' + ''.join(f'{v:02X}' for v in c)

# Each colour comes in three cuts, lit from a slightly different spot, so neighbouring
# pieces of the same glass don't look flat.
VAR = [(0.42, 0.36), (0.6, 0.5), (0.38, 0.62)]
used = sorted({(p[1], p[2]) for p in D['pieces']})
grads = {f'{c}{v}': [VAR[v][0], VAR[v][1], shade(D['pal'][c], 0.34), D['pal'][c], shade(D['pal'][c], -0.45)] for c, v in used}

def points(d):
    """Every vertex of a path made of M (absolute) and l (relative) moves, per subpath."""
    out = []
    for sub in re.findall(r'M[^M]*', d):
        nums = [float(n) for n in re.findall(r'-?\d+(?:\.\d+)?', sub)]
        x, y = nums[0], nums[1]
        pts = [(x, y)]
        for i in range(2, len(nums) - 1, 2):
            x += nums[i]; y += nums[i + 1]
            pts.append((x, y))
        out.append(pts)
    return out

def first_point(d):
    n = re.findall(r'-?\d+(?:\.\d+)?', d)
    return float(n[0]), float(n[1])

def box_of(paths, dots, pad=3):
    xs, ys = [], []
    for d in paths:
        for sub in points(d):
            xs += [p[0] for p in sub]; ys += [p[1] for p in sub]
    for x, y, r, *_ in dots:
        xs += [x - r, x + r]; ys += [y - r, y + r]
    x0, y0 = int(min(xs) - pad), int(min(ys) - pad)
    return [x0, y0, int(max(xs) + pad + 1) - x0, int(max(ys) + pad + 1) - y0]

def centre(d):
    pts = [p for sub in points(d) for p in sub]
    return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)

def kmeans(xy, k, seed):
    """Split pieces into k clumps of neighbours, so a ground or border arrives a few pieces at a time."""
    xy = np.array(xy)
    r = np.random.default_rng(seed)
    c = xy[r.choice(len(xy), k, replace=False)]
    for _ in range(40):
        lab = np.argmin(((xy[:, None] - c[None]) ** 2).sum(-1), axis=1)
        c = np.array([xy[lab == i].mean(0) if (lab == i).any() else c[i] for i in range(k)])
    return lab

# ---- chunks: what flies in together ----------------------------------------------------
# Scenes, figures and the rose's roundels arrive whole, the way a glazier sets a finished
# panel; the plain grounds and the borders arrive a dozen pieces at a time.
chunks = []
for g in D['groups']:
    gid = g['id']
    ps = [p for p in D['pieces'] if p[0] == gid]
    if not ps:
        continue
    pt = [p for p in D['paint'] if p[0] == gid]
    dt = [p for p in D['dots'] if p[0] == gid]
    split = gid.endswith('-ground') or gid.endswith('-border')
    if split:
        cs = [centre(p[3]) for p in ps]
        k = max(2, round(len(ps) / 12))
        lab = kmeans(cs, k, seed=len(chunks))
        cents = [np.mean([cs[i] for i in range(len(ps)) if lab[i] == j], axis=0) for j in range(k)]
        near = lambda x, y: int(np.argmin([(x - c[0]) ** 2 + (y - c[1]) ** 2 for c in cents]))
        parts = [([ps[i] for i in range(len(ps)) if lab[i] == j],
                  [q for q in pt if near(*first_point(q[1])) == j],
                  [q for q in dt if near(q[1], q[2]) == j]) for j in range(k)]
    else:
        parts = [(ps, pt, dt)]
    for j, (pp, ptt, dtt) in enumerate(parts):
        if not pp:
            continue
        runs = []
        for _, c, v, d, thin in pp:
            key = f'{c}{v}'
            if runs and runs[-1][0] == key and runs[-1][1] == thin:
                runs[-1][2] += d
            else:
                runs.append([key, thin, d])
        paint = {}
        for _, d, w, op in ptt:
            paint.setdefault((w, op), []).append(d)
        dots = [q[1:] for q in dtt]
        box = box_of([p[3] for p in pp], dots)
        cx, cy = (round(box[0] + box[2] / 2, 1), round(box[1] + box[3] / 2, 1)) if split else (g['cx'], g['cy'])
        chunks.append({
            'id': gid if not split else f'{gid}{j}', 'group': gid, 'ring': g['ring'], 'cx': cx, 'cy': cy,
            'box': box, 'runs': runs,
            'paint': [[''.join(ds), w, op] for (w, op), ds in paint.items()],
            'dots': dots,
        })

# ---- choreography ----------------------------------------------------------------------
FLIGHT_MS = 520          # each chunk's snap into place, start to settled
FRAME_MS = 600           # the frosted frame fading in first
ROSE = (0, -160)
def arrival(c):
    """When a chunk sets off, in ms. The lancets build from the sill up, all three at
    once, each panel's ground and border just before its scene, its figures just after.
    Then the rose fills from its centre out."""
    ring, x, y = c['ring'], c['cx'], c['cy']
    jitter = rnd.uniform(0, 160)
    if c['group'].startswith('R-'):
        r = math.hypot(x - ROSE[0], y - ROSE[1])
        a = (math.atan2(y - ROSE[1], x - ROSE[0]) + math.pi * 2.5) % (2 * math.pi)
        return 2900 + r / 63 * 650 + a / (2 * math.pi) * 260 + jitter * 0.5
    up = min(1, max(0, (226 - y) / 260))          # 0 at the sill, 1 at the lancets' tips
    lancet = {'P': 0, 'I': 90, 'J': 45}[c['group'][0]]
    layer = {0: 0, 3: 60, 1: 220, 2: 420}[ring]
    return FRAME_MS * 0.6 + up * 2200 + lancet + layer + jitter

MID = (0, -20)
for c in chunks:
    c['t'] = round(arrival(c))
    # Each piece snaps straight into its place: it appears a hair outside its spot and a
    # touch large, drops in, and settles. No long flight, no spin.
    ox, oy = c['cx'] - MID[0], c['cy'] - MID[1]
    ln = math.hypot(ox, oy) or 1
    ux, uy = (ox / ln, oy / ln)
    far = rnd.uniform(5, 9)
    turn = rnd.uniform(-1, 1) * (1.5 if c['ring'] == 0 else 4)
    c['from'] = [round(ux * far, 1), round(uy * far, 1), round(turn, 1), 1.12]
chunks.sort(key=lambda c: c['t'])    # also the drawing order: later arrivals lie on top
# Keep the original layering where it matters: grounds under scenes under figures.
chunks.sort(key=lambda c: {0: 0, 3: 1, 1: 2, 2: 3}[c['ring']])
ASSEMBLED_MS = max(c['t'] for c in chunks) + FLIGHT_MS

# ---- the light, and how it shimmers ----------------------------------------------------
lr = random.Random(77)
shafts = []
for sh in L['shafts']:
    pts = [(float(a), float(b)) for p in sh['paths'] for a, b in re.findall(r'(-?[\d.]+) (-?[\d.]+)', p[1])]
    x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
    y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
    shafts.append({'top': sh['top'], 'floor': sh['floor'], 'bands': sh['bands'], 'segs': sh['segs'], 'paths': sh['paths'],
                   'box': [math.floor(x0), math.floor(y0), math.ceil(x1 - x0) + 1, math.ceil(y1 - y0) + 1],
                   # each shaft breathes on its own slow beat, so together they shimmer
                   'period': lr.randrange(2600, 4600, 100), 'phase': round(lr.uniform(0, 1), 2),
                   'low': round(lr.uniform(0.45, 0.65), 2), 'drift': round(lr.uniform(3, 8), 1),
                   # and its colour drifts, slower still, part way to its second colour
                   'hue': [lr.randrange(6000, 9000, 250), round(lr.uniform(0, 0.4), 2)]})
# Everything starts moving the moment the window is whole, each already part way
# through its beat (its phase, 0 to 1), so the light shimmers at once, not in turns.
pools = [dict(p, period=lr.randrange(3400, 5600, 100), phase=round(lr.uniform(0, 1), 2)) for p in L['pools']]
BLOOM = {'cx': 0, 'cy': -20, 'rx': 270, 'ry': 340}

# Glints: small sparks of sun caught in the glass, on light and gold pieces across the
# window, each twinkling in its turn.
cand = []
for p in D['pieces']:
    if p[1] in ('W0', 'W2', 'Y0', 'F0') and not p[4]:
        x, y = centre(p[3])
        cand.append((x, y))
lr.shuffle(cand)
glints = []
for x, y in cand:
    if all(math.hypot(x - g[0], y - g[1]) > 34 for g in glints):
        glints.append([round(x, 1), round(y, 1), round(lr.uniform(5, 9), 1), lr.randrange(0, 1200, 50), lr.randrange(2400, 4200, 100)])   # the first sparks all within a second or so
    if len(glints) == 16:
        break

HUE_SHIFT = 0.45   # how far toward its second colour the light drifts at most
light = {'bloom': BLOOM, 'shafts': shafts, 'pools': pools, 'glints': glints}
timing = {'frameMs': FRAME_MS, 'flightMs': FLIGHT_MS, 'assembledMs': ASSEMBLED_MS}
frame_rr = random.Random(3)
panes = [[d, 1 if frame_rr.random() < 0.6 else 0, round(frame_rr.uniform(0.03, 0.12), 2)] for d in D['panes']]
frame = {
    'outer': D['outer'], 'outerIn': D['outerIn'], 'open': D['open'],
    'lancets': D['lancets'], 'rose': D['rose'], 'bars': D['bars'],
    'panes': panes, 'paneLeads': ''.join(D['panes']),
}
for c in chunks:
    del c['group']

j = lambda v: json.dumps(v, separators=(',', ':'))
ts = f'''// GENERATED by scripts/chartres-window/emit.py. Don't edit by hand: change the generator and run it again.
//
// The window on the welcome screen, after the west front of Chartres Cathedral: three lancets of
// 1145-55 (the Passion on the left, the life of Christ in the middle, the Tree of Jesse on the right)
// under the west rose of about 1215 (Christ as judge in the middle). Simplified to fit a phone.
// Everything is in the window's own units, the box VIEWBOX describes. Times are in ms.

/** x, y, width, height of the window. */
export const VIEWBOX = {j(D['vb'])} as const;

/** The light that falls through the window, in the same units: wider and much taller than it. */
export const LIGHT_VIEWBOX = [-480, -272, 960, 1040] as const;

/** How the window comes together: the frame fades in, then each piece snaps into place over flightMs; all are set by assembledMs. */
export const TIMING = {j(timing)} as const;

/** Radial gradient for each cut of glass: centre x, centre y, then lit, base and dark colours. */
export const GRADIENTS: Record<string, [number, number, string, string, string]> = {j(grads)};

export type GlassGroup = {{
  id: string;
  /** 0 grounds, 1 medallions and the tree, 2 figures, 3 borders and the rose's outer ring. */
  ring: 0 | 1 | 2 | 3;
  cx: number;
  cy: number;
  /** x, y, width, height that holds every piece, paint stroke and dot. */
  box: [number, number, number, number];
  /** When it sets off, ms after the welcome starts. */
  t: number;
  /** Where it flies in from: dx, dy (window units), turn (degrees), starting scale. */
  from: [number, number, number, number];
  /** Glass: gradient key, 1 for a thin lead line, path. */
  runs: [string, 0 | 1, string][];
  /** Painted lines (faces, folds): path, width, opacity. */
  paint: [string, number, number][];
  /** Painted dots (pearls, eyes): x, y, r, colour, opacity. */
  dots: [number, number, number, string, number][];
}};

/** The glass, in the order it's drawn: scenes, a dozen pieces of ground, a figure. Each flies in as one. */
export const GROUPS: GlassGroup[] = {j(chunks)};

/** The stonework and frosted glass round the window, and the iron bars across it. */
export const FRAME = {j(frame)} as {{
  outer: string;
  outerIn: string;
  /** Every opening the colored glass fills. */
  open: string;
  lancets: string[];
  rose: string;
  bars: string;
  /** Frosted pane, 1 for a white tint or 0 for a blue one, tint opacity. */
  panes: [string, 0 | 1, number][];
  paneLeads: string;
}};

export type Shaft = {{
  /** Where it starts (behind the window) and fades out, in y. */
  top: number;
  floor: number;
  /** Its colours across its width, left to right: where (0 to 1), the colour, and the
   *  colour it drifts toward. Each is the glass that part of the shaft passes through. */
  bands: [number, string, string][];
  /** The shaft cut into segments down its length, so the colours follow the rays as it
   *  widens: for each, its gradient's line across the shaft (x1, y1, x2, y2), square to
   *  the middle ray. */
  segs: [number, number, number, number][];
  /** Its shapes, three layers wide to narrow for soft edges: segment, path, opacity. */
  paths: [number, string, number][];
  box: [number, number, number, number];
  /** One slow breath, ms; how far into it the shaft starts (0 to 1), so the shafts move
   *  at once but out of step; how dim it gets (of full); how far it sways sideways. */
  period: number;
  phase: number;
  low: number;
  drift: number;
  /** The slower drift of its colour: period, ms, and how far into it it starts (0 to 1). */
  hue: [number, number];
}};

/** A pool of light where a shaft lands, in the colours of the ribbons above it. */
export type Pool = {{ shaft: number; cx: number; cy: number; rx: number; ry: number; a: string; b: string; o: number; period: number; phase: number }};

/** How far toward its second colour the light drifts at most. Kept slight. */
export const HUE_SHIFT = {HUE_SHIFT};

/** Colored light falling from the window, in LIGHT_VIEWBOX units, and how it shimmers. */
export const LIGHT = {j(light)} as {{
  bloom: {{ cx: number; cy: number; rx: number; ry: number }};
  shafts: Shaft[];
  pools: Pool[];
  /** Sparks of sun in the glass: x, y, size, delay, period. */
  glints: [number, number, number, number, number][];
}};
'''
open(os.path.join(OUT, 'chartresWindow.ts'), 'w').write(ts)
frost = base64.b64encode(open(os.path.join(HERE, 'frost.png'), 'rb').read()).decode()
open(os.path.join(OUT, 'frostTexture.ts'), 'w').write(
    "// GENERATED by scripts/chartres-window/emit.py from frost.png: the grain of frosted glass,\n"
    "// a tile that repeats without seams. Inline so it draws the same on phones and the web.\n"
    f"export const FROST_PNG = 'data:image/png;base64,{frost}';\n")
json.dump({'vb': D['vb'], 'timing': timing, 'grads': grads, 'groups': chunks, 'frame': frame, 'light': dict(light, hueShift=HUE_SHIFT),
           'frost': 'data:image/png;base64,' + frost},
          open(os.path.join(HERE, 'welcome.json'), 'w'), separators=(',', ':'))
print(len(chunks), 'chunks', len(glints), 'glints', 'assembled at', ASSEMBLED_MS, 'ms', len(ts), 'bytes')
print(sorted(c['t'] for c in chunks)[:5], sorted(c['t'] for c in chunks)[-5:])
