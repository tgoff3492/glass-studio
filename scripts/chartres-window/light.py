"""Light coming through the window: a shaft from each lancet and the rose, coloured across
its width by the glass it passes through, and pools of those colours where it lands.

Each band across a shaft has two colours: the colour most of its strip of glass is, and
the next most.
The app fades slowly part of the way from one to the other, so the colour shifts a little
as if the sun were moving, and it is always a colour that is really in the window.

All in the window's own units (viewBox -160 -272 320 504), so the app and the preview place
them the same way. Reads data.json (run gen4.py first), writes light.json."""
import json, math, re
from collections import defaultdict

D = json.load(open('data.json'))
PAL = D['pal']

# lancet, top y, top x0,x1, bottom x0,x1 (at y 760), opacity, ribbons, the glass to sample
# (x0, x1, y0, y1 in window units; the rose samples by distance from its centre instead)
SHAFTS = [
    ('P', 120, -122, -64, -100, 44, 0.36, 7, (-124, -62, 20, 214)),
    ('I', 120, -36, 36, 8, 176, 0.38, 9, (-38, 38, 0, 214)),
    ('J', 120, 52, 114, 148, 300, 0.34, 7, (50, 112, 20, 214)),
    ('R', -150, -44, 44, 56, 256, 0.16, 7, (-63, 63, -223, -97)),
]
FLOOR = 760

def pts(d):
    """Absolute points of a path written as M then relative l steps (how gen4 writes pieces)."""
    out = []
    for sub in re.findall(r'M[^M]*', d):
        nums = [float(n) for n in re.findall(r'-?\d+(?:\.\d+)?', sub)]
        x, y = nums[0], nums[1]
        out.append((x, y))
        rel = 'l' in sub
        for i in range(2, len(nums) - 1, 2):
            x, y = (x + nums[i], y + nums[i + 1]) if rel else (nums[i], nums[i + 1])
            out.append((x, y))
    return out

def area(p):
    return abs(sum(p[i][0] * p[i - 1][1] - p[i - 1][0] * p[i][1] for i in range(len(p)))) / 2

glass = []  # (x, y, area, colour key) for every piece of coloured glass
for g, key, _ring, d, *_ in D['pieces']:
    if key == 'K0':        # the brown of the lead's shadow lets no light through
        continue
    p = pts(d)
    if len(p) < 3:
        continue
    glass.append((g[0], sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p), area(p), key))

def lit(hexc, white=0.32):
    """The colour glass throws: mixed toward white and brought up to full brightness."""
    r, g, b = (int(hexc[i:i + 2], 16) for i in (1, 3, 5))
    r, g, b = (c + (255 - c) * white for c in (r, g, b))
    k = 255 / max(r, g, b)
    return '#%02X%02X%02X' % tuple(round(min(255, c * k)) for c in (r, g, b))

def colours(inside):
    """The two colours most of the glass in a strip is, by area, as the light they throw.
    Whites count for half, so a scene's blue ground wins over a thin pearl border."""
    fam, shade = defaultdict(float), defaultdict(float)
    for g, x, y, a, key in glass:
        if inside(g, x, y):
            fam[key[0]] += a * (0.5 if key[0] in 'WF' else 1)
            shade[key] += a
    top = sorted(fam, key=fam.get, reverse=True)[:2] or ['W']
    pick = [lit(PAL[max((k for k in shade if k[0] == f), key=shade.get)]) for f in top if any(k[0] == f for k in shade)]
    pick = pick or ['#FFFFFF']
    return pick[0], pick[-1]

SEGMENTS = 12                  # the colour bands are re-aimed this often down the shaft
LAYERS = ((1.0, 0.5), (0.62, 0.5), (0.28, 0.5))   # wide to narrow, so the edges are soft

shafts, pools = [], []
for lancet, top, ta, tb, ba, bb, op, n, (sx0, sx1, sy0, sy1) in SHAFTS:
    # the colour of each band of the shaft: the glass in that strip of the lancet
    bands = []
    for k in range(n):
        gx0, gx1 = sx0 + (sx1 - sx0) * k / n, sx0 + (sx1 - sx0) * (k + 1) / n
        if lancet == 'R':
            inside = lambda g, x, y: g == 'R' and gx0 <= x < gx1
        else:
            inside = lambda g, x, y: g == lancet and gx0 <= x < gx1 and sy0 <= y < sy1
        a, b = colours(inside)
        bands.append([round((k + 0.5) / n, 3), a, b])

    def edge(y, f, side):
        """x of the shaft's edge at height y, for a layer f as wide as the whole."""
        u = (y - top) / (FLOOR - top)
        x0, x1 = ta + (ba - ta) * u, tb + (bb - tb) * u
        c, h = (x0 + x1) / 2, (x1 - x0) / 2 * f
        return round(c + side * h, 1)

    # The bands follow the rays as the shaft widens: each segment of the shaft has its own
    # left-to-right gradient, aimed across the shaft at the segment's middle.
    segs, paths = [], []
    for j in range(SEGMENTS):
        y0, y1 = top + (FLOOR - top) * j / SEGMENTS, top + (FLOOR - top) * (j + 1) / SEGMENTS
        ym = (y0 + y1) / 2
        # aim the gradient square to the shaft's middle ray, so the bands slant with it
        l, r = edge(ym, 1, -1), edge(ym, 1, 1)
        c, h = (l + r) / 2, (r - l) / 2
        slope = ((tb + bb) / 2 - (ta + ba) / 2) / (FLOOR - top)      # dx per dy of the middle ray
        k = h / (1 + slope * slope)
        segs.append([round(c - k, 1), round(ym + k * slope, 1), round(c + k, 1), round(ym - k * slope, 1)])
        y0, y1 = round(y0, 1), round(y1, 1)
        for f, o in LAYERS:
            paths.append([j, f'M{edge(y0, f, -1)} {y0}L{edge(y0, f, 1)} {y0}L{edge(y1, f, 1)} {y1}L{edge(y1, f, -1)} {y1}Z', round(op * o, 3)])
    shafts.append({'lancet': lancet, 'top': top, 'floor': FLOOR, 'bands': bands, 'segs': segs, 'paths': paths})

    # where the shaft lands: three pools across its foot, in the colours of the glass above
    if lancet != 'R':
        fy = 690
        x0, x1 = edge(fy, 1, -1), edge(fy, 1, 1)
        for j in range(3):
            band = bands[min(n - 1, int(n * (j + 0.5) / 3))]
            pools.append({'shaft': len(shafts) - 1, 'cx': round(x0 + (x1 - x0) * (j + 0.5) / 3, 1), 'cy': fy + (j - 1) * 8,
                          'rx': round((x1 - x0) / 3 * 0.95, 1), 'ry': 30,
                          'a': band[1], 'b': band[2], 'o': round(op * 0.55, 3)})

json.dump({'shafts': shafts, 'pools': pools}, open('light.json', 'w'), indent=1)
for s in shafts:
    print(s['lancet'], ' '.join(f'{c[1]}>{c[2]}' for c in s['bands']))
