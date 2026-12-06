import { memo } from 'react';
import { Animated } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Image,
  LinearGradient,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { FRAME, GRADIENTS, LIGHT, LIGHT_VIEWBOX, VIEWBOX, type GlassGroup } from '@/domain/chartresWindow';
import { FROST_PNG } from '@/domain/frostTexture';

// The parts of the Chartres window on the welcome screen, each its own drawing so the
// screen can bring them in one at a time: the frosted frame, the colored glass (one
// group at a time), the lead and iron that hold it, and the light that falls through.
// Everything is drawn in the window's own units (see domain/chartresWindow) and scaled
// to the width it's given.

const LEAD = '#0D111C';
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

/** Width of the light for a window this wide; it starts at the window's top-left less this offset. */
export function lightLayout(windowWidth: number) {
  const s = windowWidth / VIEWBOX[2];
  return {
    left: (LIGHT_VIEWBOX[0] - VIEWBOX[0]) * s,
    top: (LIGHT_VIEWBOX[1] - VIEWBOX[1]) * s,
    width: LIGHT_VIEWBOX[2] * s,
    height: LIGHT_VIEWBOX[3] * s,
  };
}

/**
 * Colored light falling from the window onto the screen below it: a soft bloom, shafts
 * from each lancet and the rose, and pools of color where they land. A still for now;
 * the shafts are separate shapes so they can drift or shimmer later.
 */
export const LightFall = memo(function LightFall({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} viewBox={box(LIGHT_VIEWBOX)}>
      <Defs>
        <RadialGradient id="cw-bloom" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#FFE9B8" stopOpacity="0.42" />
          <Stop offset="0.45" stopColor="#9DB4FF" stopOpacity="0.16" />
          <Stop offset="1" stopColor="#9DB4FF" stopOpacity="0" />
        </RadialGradient>
        {LIGHT.pools.map((p, i) => (
          <RadialGradient key={i} id={`cw-pool${i}`} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={p.c} stopOpacity={p.o} />
            <Stop offset="1" stopColor={p.c} stopOpacity="0" />
          </RadialGradient>
        ))}
        {LIGHT.shafts.map((s, i) => (
          <LinearGradient key={i} id={`cw-shaft${i}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={s.c} stopOpacity={s.o * 0.3} />
            <Stop offset="0.2" stopColor={s.c} stopOpacity={s.o} />
            <Stop offset="1" stopColor={s.c} stopOpacity="0" />
          </LinearGradient>
        ))}
      </Defs>
      <Ellipse cx={0} cy={-20} rx={270} ry={340} fill="url(#cw-bloom)" />
      {LIGHT.pools.map((p, i) => (
        <Ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={`url(#cw-pool${i})`} />
      ))}
      {LIGHT.shafts.map((s, i) => (
        <Path key={i} d={s.d} fill={`url(#cw-shaft${i})`} />
      ))}
    </Svg>
  );
});
