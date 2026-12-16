import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { Swatch } from '@/components/glass/Swatch';
import { space, tapTarget, type, useColors } from '@/theme/theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
};

export function Button({ label, onPress, variant = 'primary', disabled, style, accessibilityHint }: ButtonProps) {
  const c = useColors();
  const bg = variant === 'primary' ? c.fill : variant === 'danger' ? c.danger : c.surface;
  const fg = variant === 'secondary' ? c.accent : c.onFill;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          // Primary buttons get the dark lead outline, like a piece of glass set in came.
          borderColor: variant === 'secondary' ? c.border : variant === 'primary' ? c.lead : bg,
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      <Text style={[styles.buttonText, { color: variant === 'danger' ? c.onDanger : fg }]}>{label}</Text>
    </Pressable>
  );
}

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  swatch?: string;
};

/** A tappable choice. Used for filters and for picking one option in forms. */
export function Chip({ label, selected, onPress, swatch }: ChipProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? c.fill : c.surface,
          borderColor: selected ? c.lead : c.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      {swatch && <Swatch fill={swatch} style={[styles.swatch, { borderColor: c.lead }]} />}
      <Text style={[styles.chipText, { color: selected ? c.onFill : c.text }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

type FieldProps = TextInputProps & {
  label: string;
  hint?: string;
  error?: string;
};

export function Field({ label, hint, error, style, ...input }: FieldProps) {
  const c = useColors();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: c.text }]}>{label}</Text>
      {hint && <Text style={[styles.hint, { color: c.muted }]}>{hint}</Text>}
      <TextInput
        placeholderTextColor={c.muted}
        accessibilityLabel={label}
        style={[
          styles.input,
          { color: c.text, backgroundColor: c.input, borderColor: error ? c.danger : c.border },
          input.multiline && styles.multiline,
          style,
        ]}
        {...input}
      />
      {error && <Text style={[styles.error, { color: c.danger }]}>{error}</Text>}
    </View>
  );
}

export function Label({ children, hint, error }: { children: string; hint?: string; error?: string }) {
  const c = useColors();
  return (
    <View style={styles.labelBlock}>
      <Text style={[styles.label, { color: c.text }]}>{children}</Text>
      {hint && <Text style={[styles.hint, { color: c.muted }]}>{hint}</Text>}
      {error && <Text style={[styles.error, { color: c.danger }]}>{error}</Text>}
    </View>
  );
}

/** Two or three side-by-side choices that switch what the screen shows. */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const c = useColors();
  return (
    <View style={[styles.segment, { backgroundColor: c.accentSoft }]} accessibilityRole="tablist">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.segmentItem, selected && { backgroundColor: c.surface, borderColor: c.border }]}
          >
            <Text style={[styles.segmentText, { color: selected ? c.text : c.accent }]} numberOfLines={1} adjustsFontSizeToFit>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A white card with a small heading, and an optional link on the right like "+ Add". */
export function Section({ title, action, children }: { title: string; action?: { label: string; onPress: () => void }; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: c.muted }]} accessibilityRole="header">
          {title.toUpperCase()}
        </Text>
        {action && (
          <Pressable onPress={action.onPress} accessibilityRole="button" hitSlop={8} style={styles.sectionAction}>
            <Text style={[styles.sectionActionText, { color: c.accent }]}>{action.label}</Text>
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

/** Centers content and keeps it a comfortable width on iPad. */
export function Column({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.column, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  button: {
    minHeight: tapTarget,
    borderRadius: 12,
    borderWidth: 2,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: type.body, fontWeight: '700' },
  chip: {
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  chipText: { fontSize: type.label, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  swatch: { width: 18, height: 18, borderRadius: 9, borderWidth: 2 },
  field: { gap: space.xs },
  labelBlock: { gap: space.xs, marginBottom: space.xs },
  label: { fontSize: type.label, fontWeight: '700' },
  hint: { fontSize: type.small },
  input: {
    minHeight: tapTarget,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: space.md,
    fontSize: type.body,
  },
  multiline: { minHeight: 110, paddingTop: space.md, textAlignVertical: 'top' },
  error: { fontSize: type.small, fontWeight: '600' },
  column: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  segment: { flexDirection: 'row', borderRadius: 12, padding: 4, gap: 4 },
  segmentItem: { flex: 1, minHeight: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 4 },
  segmentText: { fontSize: type.label, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: 12, padding: space.md, gap: space.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  sectionTitle: { fontSize: type.small, fontWeight: '800', letterSpacing: 0.8 },
  sectionAction: { minHeight: 44, justifyContent: 'center' },
  sectionActionText: { fontSize: type.label, fontWeight: '800' },
});
