import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { FiringNote } from '@/db/types';
import { FIRING_RESULTS, dayLabel, localToday, processLabel, shiftDay } from '@/domain/firing';
import { photoUri } from '@/lib/photoUri';
import { space, tapTarget, type, useColors } from '@/theme/theme';

/** ‹ Today › — moves a day at a time, so she never types a date. */
export function DayStepper({ day, onChange, label }: { day: string; onChange: (d: string) => void; label: string }) {
  const c = useColors();
  const today = localToday();
  const text = dayLabel(day, today);
  const step = (n: number) => onChange(shiftDay(day, n));
  return (
    <View style={[styles.stepper, { borderColor: c.border, backgroundColor: c.input }]} accessibilityLabel={`${label}: ${text}`}>
      <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel="A day earlier" hitSlop={8} style={styles.stepButton}>
        <Ionicons name="chevron-back" size={28} color={c.accent} />
      </Pressable>
      <Text style={[styles.stepText, { color: c.text }]}>{text}</Text>
      <Pressable
        onPress={() => step(1)}
        disabled={day >= today}
        accessibilityRole="button"
        accessibilityLabel="A day later"
        accessibilityState={{ disabled: day >= today }}
        hitSlop={8}
        style={[styles.stepButton, { opacity: day >= today ? 0.3 : 1 }]}
      >
        <Ionicons name="chevron-forward" size={28} color={c.accent} />
      </Pressable>
    </View>
  );
}

export function ResultBadge({ result }: { result: FiringNote['result'] }) {
  const c = useColors();
  const r = FIRING_RESULTS.find((x) => x.value === result);
  if (!r) return null;
  const color = result === 'loved' ? c.danger : result === 'redo' ? c.coe96 : c.muted;
  return (
    <View style={styles.badge}>
      <Ionicons name={r.icon} size={16} color={color} />
      <Text style={[styles.badgeText, { color }]}>{r.label}</Text>
    </View>
  );
}

/** One firing in a list: photo, kind and day, what she set, and how it came out. */
export function FiringRow({ note, title, onPress }: { note: FiringNote; title?: string; onPress: () => void }) {
  const c = useColors();
  const photo = note.after_photo_uri ?? note.before_photo_uri;
  const when = `${processLabel(note.process)} · ${dayLabel(note.fired_on, localToday())}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, when, note.settings].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
    >
      {photo ? (
        <Image source={{ uri: photoUri(photo) }} style={[styles.thumb, { borderColor: c.border }]} contentFit="cover" />
      ) : (
        <View style={[styles.thumb, styles.icon, { borderColor: c.border, backgroundColor: c.accentSoft }]}>
          <Ionicons name="flame-outline" size={24} color={c.accent} />
        </View>
      )}
      <View style={styles.rowText}>
        {title && (
          <Text style={[styles.rowTitle, { color: c.text }]} numberOfLines={1}>
            {title}
          </Text>
        )}
        <Text style={[title ? styles.rowSub : styles.rowTitle, { color: title ? c.muted : c.text }]}>{when}</Text>
        {note.settings && (
          <Text style={[styles.rowSub, { color: c.text }]} numberOfLines={2}>
            {note.settings}
          </Text>
        )}
        <ResultBadge result={note.result} />
      </View>
      <Ionicons name="chevron-forward" size={22} color={c.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, minHeight: tapTarget },
  stepButton: { width: tapTarget, minHeight: tapTarget, alignItems: 'center', justifyContent: 'center' },
  stepText: { flex: 1, textAlign: 'center', fontSize: type.body, fontWeight: '700' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badgeText: { fontSize: type.small, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: tapTarget, paddingVertical: space.xs },
  thumb: { width: 56, height: 56, borderRadius: 10, borderWidth: 1 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2, minWidth: 0 },
  rowTitle: { fontSize: type.body, fontWeight: '700' },
  rowSub: { fontSize: type.label },
});
