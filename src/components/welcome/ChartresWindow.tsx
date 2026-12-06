import { memo, useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Image,
  LinearGradient,
  Mask,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { FRAME, GRADIENTS, HUE_SHIFT, LIGHT, LIGHT_VIEWBOX, VIEWBOX, type GlassGroup, type Pool, type Shaft } from '@/domain/chartresWindow';
import { FROST_PNG } from '@/domain/frostTexture';

// The parts of the Chartres window on the welcome screen, each its own drawing so the
// screen can bring them in one at a time: the frosted frame, the colored glass (one
// group at a time), the lead and iron that hold it, and the light that falls through.
// Everything is drawn in the window's own units (see domain/chartresWindow) and scaled
// to the width it's given.

const LEAD = '#0D111C';
const native = Platform.OS !== 'web';
const PAINT = '#2A1A10';
const box = (b: readonly number[]) => b.join(' ');

/** Height for a window drawn this wide. */
export function windowHeight(width: number) {
  return (width * VIEWBOX[3]) / VIEWBOX[2];
}

/** The lancets' and the rose's own frames, drawn under the glass and again over it. */
function OpeningFrames() {
  return (
    <>
      {FRAME.lancets.map((d) => (
        <G key={d}>
          <Path d={d} fill="none" stroke="#262C46" strokeWidth={4.2} />
          <Path d={d} fill="none" stroke="#8A94B8" strokeWidth={0.8} opacity={0.6} transform="translate(-0.8 -0.8)" />
        </G>
      ))}
      <Path d={FRAME.rose} fill="none" stroke="#262C46" strokeWidth={3} />
      <Path d={FRAME.outer} fill="none" stroke="#2A3150" strokeWidth={5} />
      <Path d={FRAME.outerIn} fill="none" stroke="#E4EAF7" strokeWidth={1} opacity={0.55} />
    </>
  );
}

/** The frosted glass round the window, with its openings dark until the colored glass arrives. */
export const WindowFrame = memo(function WindowFrame({ width }: { width: number }) {
  return (
    <Svg width={width} height={windowHeight(width)} viewBox={box(VIEWBOX)}>
      <Defs>
        <LinearGradient id="cw-frost" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#C3CDE8" />
          <Stop offset="0.55" stopColor="#AEBBDF" />
          <Stop offset="1" stopColor="#8E9CC8" />
        </LinearGradient>
        <RadialGradient id="cw-frost-glow" cx="0.5" cy="0.42" r="0.6">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </RadialGradient>
        <Pattern id="cw-grain" width="80" height="80" patternUnits="userSpaceOnUse">
          <Image width="80" height="80" href={FROST_PNG} />
        </Pattern>
      </Defs>
      <Path d={FRAME.outer} fill="url(#cw-frost)" />
      <Path d={FRAME.outer} fill="url(#cw-frost-glow)" />
      {FRAME.panes.map(([d, white, tint]) => (
        <Path key={d} d={d} fill={white ? '#FFFFFF' : '#1B2244'} fillOpacity={tint} />
      ))}
      <Path d={FRAME.outer} fill="url(#cw-grain)" />
      <Path d={FRAME.paneLeads} fill="none" stroke="#3A4266" strokeWidth={1.5} strokeLinejoin="round" />
      <Path d={FRAME.open} fill="#0B1022" />
      <OpeningFrames />
    </Svg>
  );
});

/**
 * One group of glass (a scene, a figure, a border), drawn only as big as it needs to be,
 * so dozens of them can fly in without each holding a whole window's worth of pixels.
 */
export const GlassPieces = memo(function GlassPieces({ group, scale }: { group: GlassGroup; scale: number }) {
  const [x, y, w, h] = group.box;
  const cuts = [...new Set(group.runs.map((r) => r[0]))];
  return (
    <Svg width={w * scale} height={h * scale} viewBox={`${x} ${y} ${w} ${h}`}>
      <Defs>
        {cuts.map((k) => {
          const [cx, cy, lit, base, dark] = GRADIENTS[k];
          return (
            <RadialGradient key={k} id={`${group.id}-${k}`} cx={String(cx)} cy={String(cy)} r="0.78">
              <Stop offset="0" stopColor={lit} />
              <Stop offset="0.55" stopColor={base} />
              <Stop offset="1" stopColor={dark} />
            </RadialGradient>
          );
        })}
      </Defs>
      <G stroke={LEAD} strokeLinejoin="round">
        {group.runs.map(([k, thin, d], i) => (
          <Path key={i} d={d} fill={`url(#${group.id}-${k})`} strokeWidth={thin ? 0.8 : 1.5} />
        ))}
      </G>
      <G fill="none" stroke={PAINT} strokeLinecap="round">
        {group.paint.map(([d, width, opacity], i) => (
          <Path key={i} d={d} strokeWidth={width} strokeOpacity={opacity} />
        ))}
      </G>
      {group.dots.map(([cx, cy, r, color, opacity], i) => (
        <Circle key={i} cx={cx} cy={cy} r={r} fill={color} fillOpacity={opacity} />
      ))}
    </Svg>
  );
});

/** The iron bars, the lead round each opening, and the shading that makes it read as glass. */
export const WindowLeading = memo(function WindowLeading({ width }: { width: number }) {
  const [x, y, w, h] = VIEWBOX;
  return (
    <Svg width={width} height={windowHeight(width)} viewBox={box(VIEWBOX)}>
      <Defs>
        <ClipPath id="cw-open">
          <Path d={FRAME.open} />
        </ClipPath>
        <RadialGradient id="cw-lit" cx="0.5" cy="0.3" r="0.75">
          <Stop offset="0" stopColor="#FFF4D6" stopOpacity="0.3" />
          <Stop offset="0.6" stopColor="#FFF4D6" stopOpacity="0.06" />
          <Stop offset="1" stopColor="#FFF4D6" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="cw-vignette" cx="0.5" cy="0.45" r="0.72">
          <Stop offset="0.5" stopColor="#05070F" stopOpacity="0" />
          <Stop offset="1" stopColor="#05070F" stopOpacity="0.6" />
        </RadialGradient>
      </Defs>
      <G clipPath="url(#cw-open)">
        <Path d={FRAME.bars} stroke="#07090F" strokeWidth={3.6} fill="none" />
        <Path d={FRAME.bars} stroke="#7A84A3" strokeWidth={0.7} fill="none" opacity={0.8} transform="translate(-0.9 -1.1)" />
        <Rect x={x} y={y} width={w} height={h} fill="url(#cw-lit)" />
      </G>
      {[...FRAME.lancets, FRAME.rose].map((d) => (
        <Path key={d} d={d} fill="url(#cw-vignette)" />
      ))}
      <OpeningFrames />
    </Svg>
  );
});

const AnimatedRect = Animated.createAnimatedComponent(Rect);

/** A band of sunlight that passes once across the glass. `sweep` runs 0 to 1. */
export function WindowSweep({ width, sweep }: { width: number; sweep: Animated.Value }) {
  return (
    <Svg width={width} height={windowHeight(width)} viewBox={box(VIEWBOX)} pointerEvents="none">
      <Defs>
        <ClipPath id="cw-sweep-clip">
          <Path d={FRAME.outer} />
        </ClipPath>
        <LinearGradient id="cw-beam" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
          <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <G clipPath="url(#cw-sweep-clip)">
        <G transform="rotate(18)">
          <AnimatedRect
            x={sweep.interpolate({ inputRange: [0, 1], outputRange: [-300, 210] })}
            y={-600}
            width={90}
            height={1200}
            fill="url(#cw-beam)"
            opacity={sweep.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] })}
          />
        </G>
      </G>
    </Svg>
  );
}

/** Where the light layer sits for a window this wide, relative to the window's top-left. */
function lightLayout(windowWidth: number) {
  const s = windowWidth / VIEWBOX[2];
  return {
    left: (LIGHT_VIEWBOX[0] - VIEWBOX[0]) * s,
    top: (LIGHT_VIEWBOX[1] - VIEWBOX[1]) * s,
    width: LIGHT_VIEWBOX[2] * s,
    height: LIGHT_VIEWBOX[3] * s,
  };
}

/** Position of a box (in light or window units, measured from `origin`) on screen. */
function place(b: readonly number[], origin: readonly number[], scale: number) {
  return { position: 'absolute' as const, left: (b[0] - origin[0]) * scale, top: (b[1] - origin[1]) * scale, width: b[2] * scale, height: b[3] * scale };
}

/** A slow breath from 0 to 1 and back, forever, starting `phase` of the way up its rise
 *  so that many of them can start together and still move out of step. */
const breathe = (v: Animated.Value, period: number, phase: number) => {
  const half = period / 2;
  const step = (to: number, duration: number) =>
    Animated.timing(v, { toValue: to, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: native, isInteraction: false });
  v.setValue(phase);
  return Animated.sequence([step(1, (1 - phase) * half), Animated.loop(Animated.sequence([step(0, half), step(1, half)]))]);
};

/** A shaft of light colored across its width by the glass it came through, blending from
 *  band to band, and fading as it falls. `pick` chooses the glass's own colors (1) or the
 *  colors they drift toward (2). */
const ShaftGlow = memo(function ShaftGlow({ id, shaft, pick }: { id: string; shaft: Shaft; pick: 1 | 2 }) {
  const [x, y, w, h] = shaft.box;
  return (
    <Svg width="100%" height="100%" viewBox={box(shaft.box)}>
      <Defs>
        <LinearGradient id={`${id}f`} gradientUnits="userSpaceOnUse" x1={0} y1={shaft.top} x2={0} y2={shaft.floor}>
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.3" />
          <Stop offset="0.2" stopColor="#FFFFFF" stopOpacity="1" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </LinearGradient>
        <Mask id={`${id}m`} maskUnits="userSpaceOnUse" x={x} y={y} width={w} height={h}>
          <Rect x={x} y={y} width={w} height={h} fill={`url(#${id}f)`} />
        </Mask>
        {shaft.segs.map(([x1, y1, x2, y2], j) => (
          <LinearGradient key={j} id={`${id}${j}`} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
            {shaft.bands.map((band) => (
              <Stop key={band[0]} offset={band[0]} stopColor={band[pick]} />
            ))}
          </LinearGradient>
        ))}
      </Defs>
      <G mask={`url(#${id}m)`}>
        {shaft.paths.map(([j, d, o]) => (
          <Path key={d} d={d} fill={`url(#${id}${j})`} opacity={o} />
        ))}
      </G>
    </Svg>
  );
});

/** A soft pool of one color where a shaft lands. */
const PoolGlow = memo(function PoolGlow({ id, pool, color }: { id: string; pool: Pool; color: string }) {
  const pb = [pool.cx - pool.rx, pool.cy - pool.ry, pool.rx * 2, pool.ry * 2];
  return (
    <Svg width="100%" height="100%" viewBox={box(pb)}>
      <Defs>
        <RadialGradient id={id} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={color} stopOpacity={pool.o} />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Ellipse cx={pool.cx} cy={pool.cy} rx={pool.rx} ry={pool.ry} fill={`url(#${id})`} />
    </Svg>
  );
});

/** The same drawing twice, one in its own colors and one in the colors it drifts toward,
 *  cross-faded by `hue` (0 own colors, 1 as far as HUE_SHIFT goes). Fading two still
 *  layers is all the phone does; the colors are never redrawn. */
function TwoColors({ hue, first, second }: { hue: Animated.Value; first: React.ReactNode; second: React.ReactNode }) {
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: hue.interpolate({ inputRange: [0, 1], outputRange: [1, 1 - HUE_SHIFT] }) }]}>{first}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: hue.interpolate({ inputRange: [0, 1], outputRange: [0, HUE_SHIFT] }) }]}>{second}</Animated.View>
    </>
  );
}

/**
 * Colored light falling from the window onto the screen below it: a soft bloom, a shaft
 * from each lancet and the rose, and pools of color where they land. Each shaft is colored
 * across its width by the glass it came through, blending band to band, so the light looks
 * poured through the window rather than laid over it. `glow` fades it in. Once `shimmer`
 * is on, each shaft and pool breathes on its own slow beat and sways a little, and its
 * colors drift slowly part of the way to the next color in its glass and back, so the
 * light shimmers and shifts like sun through stained glass. Each part is its own small
 * layer so the phone only moves and fades them, never redraws them.
 */
export function FallingLight({ windowWidth, glow, shimmer }: { windowWidth: number; glow: Animated.Value; shimmer: boolean }) {
  const layout = lightLayout(windowWidth);
  const scale = layout.width / LIGHT_VIEWBOX[2];
  const [beats] = useState(() => ({
    shafts: LIGHT.shafts.map((s) => new Animated.Value(s.phase)),
    hues: LIGHT.shafts.map((s) => new Animated.Value(s.hue[1])),
    pools: LIGHT.pools.map((p) => new Animated.Value(p.phase)),
  }));
  useEffect(() => {
    if (!shimmer) return;
    const loops = Animated.parallel([
      ...LIGHT.shafts.map((s, i) => breathe(beats.shafts[i], s.period, s.phase)),
      ...LIGHT.shafts.map((s, i) => breathe(beats.hues[i], s.hue[0], s.hue[1])),
      ...LIGHT.pools.map((p, i) => breathe(beats.pools[i], p.period, p.phase)),
    ]);
    loops.start();
    return () => loops.stop();
  }, [shimmer, beats]);

  const b = LIGHT.bloom;
  const bloomBox = [b.cx - b.rx, b.cy - b.ry, b.rx * 2, b.ry * 2];
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', ...layout, opacity: glow }}>
      <View style={place(bloomBox, LIGHT_VIEWBOX, scale)}>
        <Svg width="100%" height="100%" viewBox={box(bloomBox)}>
          <Defs>
            <RadialGradient id="cw-bloom" cx="0.5" cy="0.5" r="0.5">
              <Stop offset="0" stopColor="#FFE9B8" stopOpacity="0.42" />
              <Stop offset="0.45" stopColor="#9DB4FF" stopOpacity="0.16" />
              <Stop offset="1" stopColor="#9DB4FF" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse cx={b.cx} cy={b.cy} rx={b.rx} ry={b.ry} fill="url(#cw-bloom)" />
        </Svg>
      </View>
      {LIGHT.pools.map((p, i) => {
        const pb = [p.cx - p.rx, p.cy - p.ry, p.rx * 2, p.ry * 2];
        const v = beats.pools[i];
        return (
          <Animated.View
            key={i}
            style={[
              place(pb, LIGHT_VIEWBOX, scale),
              {
                opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
                transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.05] }) }],
              },
            ]}
          >
            <TwoColors
              hue={beats.hues[p.shaft]}
              first={<PoolGlow id={`cw-pool${i}a`} pool={p} color={p.a} />}
              second={<PoolGlow id={`cw-pool${i}b`} pool={p} color={p.b} />}
            />
          </Animated.View>
        );
      })}
      {LIGHT.shafts.map((s, i) => {
        const v = beats.shafts[i];
        return (
          <Animated.View
            key={i}
            style={[
              place(s.box, LIGHT_VIEWBOX, scale),
              {
                opacity: v.interpolate({ inputRange: [0, 1], outputRange: [s.low, 1] }),
                transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-s.drift * scale, s.drift * scale] }) }],
              },
            ]}
          >
            <TwoColors
              hue={beats.hues[i]}
              first={<ShaftGlow id={`cw-s${i}a`} shaft={s} pick={1} />}
              second={<ShaftGlow id={`cw-s${i}b`} shaft={s} pick={2} />}
            />
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}

/** A spark of sun: a soft white point with four thin rays. */
const Spark = memo(function Spark({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="-10 -10 20 20">
      <Defs>
        <RadialGradient id="cw-spark" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
          <Stop offset="0.25" stopColor="#FFF6DC" stopOpacity="0.7" />
          <Stop offset="1" stopColor="#FFF6DC" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Circle r={10} fill="url(#cw-spark)" />
      <Path d="M0 -10L0.6 0L0 10L-0.6 0ZM-10 0L0 0.6L10 0L0 -0.6Z" fill="#FFFFFF" opacity={0.85} />
    </Svg>
  );
});

/**
 * The sun catching the glass once the light is through: the whole window brightens and
 * dims a little, and sparks twinkle on its pale and gold pieces, the first ones straight
 * away and then each on its own beat.
 */
export function GlassShimmer({ width, glow, shimmer }: { width: number; glow: Animated.Value; shimmer: boolean }) {
  const scale = width / VIEWBOX[2];
  const [beats] = useState(() => ({ sheen: new Animated.Value(0), sparks: LIGHT.glints.map(() => new Animated.Value(0)) }));
  useEffect(() => {
    if (!shimmer) return;
    const twinkle = (v: Animated.Value, delay: number, period: number) =>
      Animated.sequence([
        Animated.delay(delay),
        Animated.loop(
          Animated.sequence([
            Animated.timing(v, { toValue: 1, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: native, isInteraction: false }),
            Animated.timing(v, { toValue: 0, duration: 650, easing: Easing.in(Easing.quad), useNativeDriver: native, isInteraction: false }),
            Animated.delay(period),
          ]),
        ),
      ]);
    const loops = Animated.parallel([breathe(beats.sheen, 5200, 0), ...LIGHT.glints.map(([, , , delay, period], i) => twinkle(beats.sparks[i], delay, period))]);
    loops.start();
    return () => loops.stop();
  }, [shimmer, beats]);

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: glow }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: beats.sheen.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.7] }) }]}>
        <Svg width={width} height={windowHeight(width)} viewBox={box(VIEWBOX)}>
          <Defs>
            <ClipPath id="cw-sheen-clip">
              <Path d={FRAME.open} />
            </ClipPath>
            <RadialGradient id="cw-sheen" cx="0.5" cy="0.38" r="0.7">
              <Stop offset="0" stopColor="#FFF4D6" stopOpacity="0.35" />
              <Stop offset="1" stopColor="#FFF4D6" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect x={VIEWBOX[0]} y={VIEWBOX[1]} width={VIEWBOX[2]} height={VIEWBOX[3]} fill="url(#cw-sheen)" clipPath="url(#cw-sheen-clip)" />
        </Svg>
      </Animated.View>
      {LIGHT.glints.map(([x, y, size], i) => {
        const v = beats.sparks[i];
        const px = size * 2 * scale;
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: (x - VIEWBOX[0]) * scale - px / 2,
              top: (y - VIEWBOX[1]) * scale - px / 2,
              width: px,
              height: px,
              opacity: v,
              transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-20deg', '25deg'] }) }],
            }}
          >
            <Spark size={px} />
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}
