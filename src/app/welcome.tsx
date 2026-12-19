import { useEventListener } from 'expo';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { SETTING, setSetting } from '@/db/settingsRepo';
import { WELCOME_VERSION, markWelcomePlayed } from '@/domain/welcome';
import { fonts, space } from '@/theme/theme';

// The welcome Kathryn sees every time she opens the app: "Cathedral Dawn". A stone nave
// at night, her window glowing faintly in its arch; then dawn breaks behind the glass and
// its colors pour across the floor while the camera drifts slowly toward it. The words
// rise over the lit floor. The film was rendered in Blender (stone, candles and light
// from PolyHaven) and is stored in the app, so it plays at once, with nothing to download.
// It fills the screen and is framed so it crops cleanly on both her iPhone and her iPad.
//
// The words and the button are real text over the film, not part of it, so they stay
// sharp and the button works the moment it appears. Tap anywhere to skip straight into
// the app. With Reduce Motion on, the film doesn't play: she sees its last, fully lit
// frame and the words fade in.

const FILM = require('../../assets/video/cathedral-dawn.mp4');
const FIRST_FRAME = require('../../assets/images/cathedral-dawn-first.jpg');
const LAST_FRAME = require('../../assets/images/cathedral-dawn-last.jpg');
/** Seconds into the film when the words begin to rise, once the floor is lit. */
const WORDS_AT = 4.2;
const native = Platform.OS !== 'web';

export default function WelcomeScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();

  // null until we know whether Reduce Motion is on.
  const [calm, setCalm] = useState<boolean | null>(null);
  // The film couldn't play; show its last frame instead.
  const [failed, setFailed] = useState(false);
  // Shown in place of the film when there's no film to play (Reduce Motion, or it failed).
  const still = calm === true || failed;
  const [done, setDone] = useState(false);
  const [{ words, scrim }] = useState(() => ({
    words: [0, 1, 2, 3, 4].map(() => new Animated.Value(0)),
    scrim: new Animated.Value(0),
  }));
  const wordsStarted = useRef(false);
  const skipped = useRef(false);

  const player = useVideoPlayer(FILM, (p) => {
    p.muted = true;
    p.loop = false;
    p.timeUpdateEventInterval = 0.1;
  });

  const showWords = () => {
    if (wordsStarted.current || skipped.current) return;
    wordsStarted.current = true;
    const gentle = calm === true;
    Animated.parallel([
      Animated.timing(scrim, { toValue: 1, duration: 1000, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
      Animated.stagger(
        gentle ? 180 : 280,
        words.map((w) => Animated.timing(w, { toValue: 1, duration: gentle ? 500 : 650, easing: Easing.out(Easing.cubic), useNativeDriver: native })),
      ),
    ]).start(({ finished }) => finished && setDone(true));
    tap('success');
  };

  useEffect(() => {
    markWelcomePlayed();
    // On the web the player draws the film at its own pixel size; make it fill the screen
    // like it does on iPhone and iPad.
    if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('katharos-film-fill')) {
      const style = document.createElement('style');
      style.id = 'katharos-film-fill';
      style.textContent = 'video { width: 100% !important; height: 100% !important; }';
      document.head.appendChild(style);
    }
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => !cancelled && setCalm(reduce));
    return () => {
      cancelled = true;
    };
  }, []);

  // Play the film, or with Reduce Motion show its last frame and bring the words in.
  useEffect(() => {
    if (calm === null || skipped.current) return;
    if (calm) {
      const t = setTimeout(showWords, 300);
      return () => clearTimeout(t);
    }
    player.play();
    // If the film can't report its time, the words still arrive on schedule.
    const t = setTimeout(showWords, (WORDS_AT + 1.5) * 1000);
    return () => clearTimeout(t);
    // Starts once, as soon as we know which way to play it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calm]);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (currentTime >= WORDS_AT) showWords();
  });
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') {
      setFailed(true);
      showWords();
    }
  });

  const begin = async () => {
    await setSetting(db, SETTING.welcomeSeen, new Date().toISOString()).catch(() => {});
    await setSetting(db, SETTING.welcomeVersion, WELCOME_VERSION).catch(() => {});
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  // A tap before it's done skips the rest and goes straight into the app.
  const skip = () => {
    if (skipped.current) return;
    skipped.current = true;
    player.pause();
    begin();
  };

  const rise = (v: Animated.Value) => ({
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [calm ? 0 : 14, 0] }) }],
  });

  return (
    <Pressable
      style={styles.screen}
      onPress={done ? undefined : skip}
      accessible={!done}
      accessibilityLabel={done ? undefined : 'Welcome film. Tap to skip and go to the app.'}
    >
      {/* The first frame sits underneath, so there is never a blank screen while the film starts. */}
      <Image source={still ? LAST_FRAME : FIRST_FRAME} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      {!still && <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} allowsPictureInPicture={false} playsInline />}

      {/* A soft night-violet shade over the lower floor, so the words read over the light. */}
      <Animated.View style={[styles.scrim, { opacity: scrim }]} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#0C0A1C" stopOpacity="0" />
              <Stop offset="0.38" stopColor="#0C0A1C" stopOpacity="0.62" />
              <Stop offset="1" stopColor="#0C0A1C" stopOpacity="0.9" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#shade)" />
        </Svg>
      </Animated.View>

      <View style={[styles.words, { paddingBottom: insets.bottom + 40 }]}>
        <Animated.Text style={[styles.wordmark, rise(words[0])]} accessibilityRole="header">
          KATHAROS
        </Animated.Text>
        <Animated.Text style={[styles.forName, rise(words[1])]}>For Kathryn</Animated.Text>
        <Animated.Text style={[styles.line, rise(words[2])]}>Every piece in its place.</Animated.Text>
        <Animated.Text style={[styles.small, rise(words[3])]}>
          Katharos is Greek for pure and clear, a word long tied to your name. Made with love by Taylor.
        </Animated.Text>
        <Animated.View style={[styles.buttonWrap, rise(words[4])]} pointerEvents={done ? 'auto' : 'none'}>
          <Pressable onPress={begin} accessibilityRole="button" style={({ pressed }) => [styles.button, { opacity: pressed ? 0.85 : 1 }]}>
            <Text style={styles.buttonText}>Let’s begin</Text>
          </Pressable>
        </Animated.View>
      </View>

      {!done && (
        <Text style={[styles.skip, { top: insets.top + space.sm }]} accessibilityElementsHidden importantForAccessibility="no">
          Tap to skip
        </Text>
      )}
    </Pressable>
  );
}

function tap(kind: 'success') {
  if (Platform.OS !== 'ios') return;
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/** A soft dark edge on the words, so they read over the colored light. */
const shadowed = { textShadowColor: 'rgba(10,8,24,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 };

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B0614' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '52%' },
  words: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: space.lg,
    alignSelf: 'center',
  },
  wordmark: { ...shadowed, color: '#E9DFFF', fontSize: 14, fontWeight: '600', letterSpacing: 6, marginRight: -6, textAlign: 'center' },
  forName: { ...shadowed, color: '#FFFFFF', fontFamily: fonts.displayItalic, fontSize: 46, lineHeight: 52, textAlign: 'center' },
  line: { ...shadowed, color: '#FFFFFF', fontSize: 19, fontWeight: '600', textAlign: 'center' },
  small: { ...shadowed, color: 'rgba(255,255,255,0.86)', fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 342 },
  buttonWrap: { marginTop: space.sm, alignSelf: 'stretch', alignItems: 'center' },
  button: {
    width: '100%',
    maxWidth: 342,
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: '#C9B6F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#1C2540', fontSize: 18, fontWeight: '700' },
  skip: { position: 'absolute', right: space.lg, color: 'rgba(255,255,255,0.7)', fontSize: 14 },
});
