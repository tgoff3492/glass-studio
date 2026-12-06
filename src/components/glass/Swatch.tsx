import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { MIXED_SWATCH } from '@/domain/glass';

// Mixed glass (streakies, multi-colour) has no one colour, so it gets bands of a few
// colours. A single tan square read as brown glass.
const BANDS = ['#C0392B', '#E8C21E', '#2E8B57', '#2F5FB3'];

/** A colour square. `fill` is a colour, or MIXED_SWATCH for mixed glass. */
export function Swatch({ fill, style }: { fill: string; style: StyleProp<ViewStyle> }) {
  if (fill !== MIXED_SWATCH) return <View style={[style, { backgroundColor: fill }]} />;
  return (
    <View style={[style, styles.mixed]}>
      {BANDS.map((b) => (
        <View key={b} style={[styles.band, { backgroundColor: b }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  mixed: { flexDirection: 'row', overflow: 'hidden' },
  band: { flex: 1 },
});
