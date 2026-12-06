import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { FallingLight, GlassPieces, GlassShimmer, WindowFrame, WindowLeading, WindowSweep, windowHeight } from '@/components/welcome/ChartresWindow';
import { SETTING, setSetting } from '@/db/settingsRepo';
import { GROUPS, TIMING, VIEWBOX } from '@/domain/chartresWindow';
import { WELCOME_VERSION } from '@/domain/welcome';
import { space, type } from '@/theme/theme';

// The welcome Kathryn sees the first time she opens the app: a window after the west
// front of Chartres Cathedral, set in frosted glass. It comes together piece by piece,
// from the sill up, the way a glazier builds one: grounds and borders a few pieces at a
// time, each scene as a panel, its figures after it, then the rose from its centre out.
// The moment it's whole, the lead and iron close, sunlight sweeps across and colored light
// falls through onto the screen in the colors of the glass, shimmering and shifting, all
// at once. Tap anywhere to skip. Replay it from Settings. When each piece arrives, and from how close by, is set in domain/chartresWindow.

const NIGHT = '#18203A';
const native = Platform.OS !== 'web';
/** Room the words and the button need under the window. */
const WORDS_HEIGHT = 360;

export default function WelcomeScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // As tall as the screen allows with the words still fitting under it, but never so
  // wide it crowds the edges.
  const winW = Math.round(
    Math.max(
      150,
      Math.min(
        ((height - insets.top - insets.bottom - WORDS_HEIGHT) * VIEWBOX[2]) / VIEWBOX[3],
        (height * 0.52 * VIEWBOX[2]) / VIEWBOX[3],
        (width - space.lg * 2) * 0.8,
        360,
      ),
    ),
  );
  const winH = windowHeight(winW);
  const scale = winW / VIEWBOX[2];

  // With Reduce Motion on, the glass fades into place instead of flying in, so the welcome
  // still plays, and the light stays still instead of shimmering.
  const [calm, setCalm] = useState<boolean | null>(null);

  // Animated values are made once and kept; React never needs to re-render for them.
  const [{ frame, progress, lead, sweep, glow, words }] = useState(() => ({
    frame: new Animated.Value(0),
    progress: GROUPS.map(() => new Animated.Value(0)),
    lead: new Animated.Value(0),
    sweep: new Animated.Value(0),
    glow: new Animated.Value(0),
    words: [0, 1, 2, 3, 4].map(() => new Animated.Value(0)),
  }));
  const [done, setDone] = useState(false);
  const [shimmer, setShimmer] = useState(false);
  const [showSkip, setShowSkip] = useState(true);
  const running = useRef<Animated.CompositeAnimation | null>(null);
  const skipped = useRef(false);

  const showEnd = () => {
    skipped.current = true;
    running.current?.stop();
    frame.setValue(1);
    progress.forEach((p) => p.setValue(1));
    lead.setValue(1);
    glow.setValue(1);
    sweep.setValue(1);
    setShimmer(calm !== true);
    Animated.stagger(
      120,
      words.map((w) => Animated.timing(w, { toValue: 1, duration: 350, useNativeDriver: native })),
    ).start();
    setDone(true);
  };

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => !cancelled && setCalm(reduce));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (calm === null || skipped.current) return;
    let cancelled = false;
    const show = Animated.timing(frame, { toValue: 1, duration: TIMING.frameMs, easing: Easing.out(Easing.quad), useNativeDriver: native });
    // Every piece snaps straight into its place at its own moment, quick and clean, then
    // settles with the smallest give, like glass pressed into the lead. Calm: each simply
    // fades in, a little quicker.
    const settle = Easing.bezier(0.2, 1.3, 0.35, 1);
    const pieces = GROUPS.map((g, i) =>
      Animated.sequence([
        Animated.delay(calm ? g.t * 0.6 : g.t),
        Animated.timing(progress[i], {
          toValue: 1,
          duration: calm ? 450 : TIMING.flightMs,
          easing: calm ? Easing.linear : settle,
          useNativeDriver: native,
        }),
      ]),
    );
    const close = Animated.timing(lead, { toValue: 1, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: native });
    const shine = Animated.parallel([
      // No moving beam when she's asked for less motion. The beam is drawn inside the
      // window's own outline, which the native driver can't animate, so it runs in JS.
      Animated.timing(sweep, { toValue: calm ? 0 : 1, duration: calm ? 0 : 1600, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
      Animated.timing(glow, { toValue: 1, duration: 2000, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
    ]);
    const text = Animated.stagger(
      380,
      words.map((w) => Animated.timing(w, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: native })),
    );

    running.current = Animated.parallel([show, ...pieces]);
    running.current.start(({ finished }) => {
      if (!finished || cancelled) return;
      setShowSkip(false);
      tap('soft');
      // The moment the last piece is set, it all happens at once: the lead closes, the
      // color settles in, the sun sweeps across the whole window, and the light starts
      // shimmering through. The words follow. The shimmer keeps on until she moves on.
      if (!calm) setShimmer(true);
      running.current = Animated.parallel([close, shine, Animated.sequence([Animated.delay(700), text])]);
      running.current.start(({ finished: f }) => {
        if (f && !cancelled) setDone(true);
      });
      setTimeout(() => !cancelled && tap('success'), 700);
    });
    return () => {
      cancelled = true;
      running.current?.stop();
    };
    // Plays once, as soon as we know whether to fly or fade.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calm]);

  const begin = async () => {
    await setSetting(db, SETTING.welcomeSeen, new Date().toISOString()).catch(() => {});
    await setSetting(db, SETTING.welcomeVersion, WELCOME_VERSION).catch(() => {});
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const rise = (v: Animated.Value) => ({
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
  });

  return (
    <Pressable
      style={[styles.screen, { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg }]}
      onPress={done ? undefined : showEnd}
      accessible={!done}
      accessibilityLabel={done ? undefined : 'Welcome animation. Tap to skip.'}
    >
      <NightSky />

      <View style={{ width: winW, height: winH }}>
        {/* Colored light falling through the window, onto everything below it. */}
        <FallingLight windowWidth={winW} glow={glow} shimmer={shimmer} />

        <Animated.View style={[StyleSheet.absoluteFill, { opacity: frame }]}>
          <WindowFrame width={winW} />
        </Animated.View>

        {GROUPS.map((g, i) => {
          const [dx, dy, turn, from] = calm ? [0, 0, 0, 1] : g.from;
          const v = progress[i];
          const [x, y, w, h] = g.box;
          return (
            <Animated.View
              key={g.id}
              style={{
                position: 'absolute',
                left: (x - VIEWBOX[0]) * scale,
                top: (y - VIEWBOX[1]) * scale,
                width: w * scale,
                height: h * scale,
                opacity: v.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }),
                transform: [
                  { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [dx * scale, 0] }) },
                  { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [dy * scale, 0] }) },
                  { rotate: v.interpolate({ inputRange: [0, 1], outputRange: [`${turn}deg`, '0deg'] }) },
                  { scale: v.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) },
                ],
              }}
            >
              <GlassPieces group={g} scale={scale} />
            </Animated.View>
          );
        })}

        {/* The lead and iron that hold it all together. */}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: lead }]} pointerEvents="none">
          <WindowLeading width={winW} />
        </Animated.View>

        {/* The sun catching the glass: a slow sheen and twinkling sparks. */}
        <GlassShimmer width={winW} glow={glow} shimmer={shimmer} />

        {/* Sunlight passing across the glass. */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <WindowSweep width={winW} sweep={sweep} />
        </View>
      </View>

      <View style={styles.words}>
        <Animated.Text style={[styles.wordmark, rise(words[0])]} accessibilityRole="header">
          KATHAROS
        </Animated.Text>
        <Animated.Text style={[styles.forName, rise(words[1])]}>For Kathryn</Animated.Text>
        <Animated.Text style={[styles.line, rise(words[2])]}>Every piece in its place.</Animated.Text>
        <Animated.Text style={[styles.small, rise(words[3])]}>
          Katharos is Greek for pure and clear, a word long tied to your name.{'\n'}Made with love by Taylor.
        </Animated.Text>
        <Animated.View style={[styles.buttonWrap, rise(words[4])]} pointerEvents={done ? 'auto' : 'none'}>
          <Pressable onPress={begin} accessibilityRole="button" style={({ pressed }) => [styles.button, { opacity: pressed ? 0.85 : 1 }]}>
            <Text style={styles.buttonText}>Let’s begin</Text>
          </Pressable>
        </Animated.View>
      </View>

      {!done && showSkip && (
        <Text style={[styles.skip, { top: insets.top + space.sm }]} accessibilityElementsHidden importantForAccessibility="no">
          Tap to skip
        </Text>
      )}
    </Pressable>
  );
}

/** The deep blue behind it all, a little lighter where the window hangs. */
function NightSky() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#1D2546" />
            <Stop offset="0.55" stopColor={NIGHT} />
            <Stop offset="1" stopColor="#141A31" />
          </LinearGradient>
          <RadialGradient id="sky-glow" cx="0.5" cy="0.3" r="0.55">
            <Stop offset="0" stopColor="#627AD6" stopOpacity="0.3" />
            <Stop offset="0.7" stopColor="#627AD6" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#sky)" />
        <Rect width="100%" height="100%" fill="url(#sky-glow)" />
      </Svg>
    </View>
  );
}

function tap(kind: 'soft' | 'success') {
  if (Platform.OS !== 'ios') return;
  if (kind === 'soft') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
  else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

const script = Platform.select({ ios: 'SnellRoundhand-Bold', android: 'serif', default: 'Georgia, "Times New Roman", serif' });

/** A soft dark edge on the words, so they read over the colored light. */
const shadowed = { textShadowColor: 'rgba(10,12,30,0.65)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 7 };

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: NIGHT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg },
  words: { alignItems: 'center', gap: space.sm, marginTop: space.md, maxWidth: 520 },
  wordmark: { ...shadowed, color: '#D7C9F7', fontSize: type.label, fontWeight: '700', letterSpacing: 8, textAlign: 'center', marginRight: -8 },
  forName: {
    ...shadowed,
    color: '#FFF4DA',
    fontFamily: script,
    fontSize: Platform.OS === 'ios' ? 52 : 44,
    fontStyle: Platform.OS === 'ios' ? 'normal' : 'italic',
    textAlign: 'center',
  },
  line: { ...shadowed, color: '#EEE7FB', fontSize: type.heading, fontWeight: '600', textAlign: 'center' },
  small: { ...shadowed, color: '#C9D0E4', fontSize: type.label, lineHeight: type.label * 1.45, textAlign: 'center', marginTop: space.xs },
  buttonWrap: { marginTop: space.lg, alignSelf: 'stretch' },
  button: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: '#C9B6F2',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  buttonText: { color: '#1C2540', fontSize: type.body, fontWeight: '700' },
  skip: { position: 'absolute', right: space.lg, color: '#8C96B4', fontSize: type.small },
});
