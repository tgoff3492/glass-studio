# The Chartres window

Draws the stained glass window on the welcome screen and writes it out as data the app
reads: `src/domain/chartresWindow.ts` (the glass, the frosted frame and the light) and
`src/domain/frostTexture.ts` (the frosted glass grain).

It's based on the west front of Chartres Cathedral, simplified to fit a phone:

- **Left lancet, the Passion** (bay 51, about 1145–55): the Last Supper, the Crucifixion,
  the empty tomb and Christ in majesty in round medallions.
- **Middle lancet, the life of Christ** (bay 50): the Annunciation, the Nativity, the
  Magi and the entry into Jerusalem, in square and round panels that alternate, with
  Mary enthroned at the top.
- **Right lancet, the Tree of Jesse** (bay 49): Jesse asleep at the foot, kings and Mary
  up the tree, Christ with seven doves at the top, prophets in the side panels.
- **The west rose** (about 1215): Christ as judge in the middle, rings of angels and
  apostles round him.

The real lancets have 14 to 27 scenes each; this one has four or five so they read at
this size.

## Running it

Needs Python 3 with `shapely` and `Pillow`.

```
cd scripts/chartres-window
python3 gen4.py   # the glass and the frame -> data.json
python3 light.py  # the light falling through -> light.json
python3 frost.py  # the frosted glass grain -> frost.png
python3 emit.py   # -> src/domain/chartresWindow.ts and frostTexture.ts
```

Every step is seeded, so running it again gives the same window. `geom.py` holds the
shared shapes (arches, hand-cut pieces, ellipses).

## The animation

`emit.py` also times the welcome animation, so the app and the preview play the same
thing. It splits the big background panels into chunks and gives every chunk a start
time; each snaps straight into its place and settles. `light.py` colors each shaft of
light by the glass in its lancet, band by band across its width, with a second color
for each band (the next most common glass in that strip) for the light to drift toward:

- The three lancets build from the sill up, together: ground, then border, then
  medallions, then figures.
- The rose fills from its centre out.
- The lead closes over it, and the light starts breathing through: shafts sway, their
  colors drift slowly part of the way to their second colors and back, pools of color
  below brighten and dim, and a few sparks catch in the glass.

With Reduce Motion on, the pieces fade in place in about half the time and the light
stays still.

To watch it without building the app, run `emit.py` (it also writes `welcome.json`),
then serve this folder and open `preview.html`:

```
python3 -m http.server 8000   # then open http://localhost:8000/preview.html
```

It needs `numpy` as well, for splitting the panels.
