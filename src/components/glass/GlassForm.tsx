import Ionicons from '@expo/vector-icons/Ionicons';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarcodeScanner } from '@/components/BarcodeScanner';
import { CatalogSearch } from '@/components/glass/CatalogSearch';
import { PhotoSlot } from '@/components/glass/PhotoSlot';
import { SizesEditor } from '@/components/glass/SizeRows';
import { Button, Chip, ChipRow, Column, Field, Label } from '@/components/ui';
import { glassWithBarcode, listManufacturers } from '@/db/glassRepo';
import type { Coe, GlassKind } from '@/db/types';
import { findByCode, type CatalogGlass } from '@/domain/catalog';
import {
  COLOR_FAMILIES,
  GLASS_KINDS,
  GLASS_TYPES,
  MANUFACTURERS,
  UNIT_LABELS,
  UNITS_FOR_KIND,
  kindLabel,
  validateGlassInput,
  type GlassFields,
  type GlassInput,
} from '@/domain/glass';
import type { SheetSize } from '@/domain/sizes';
import { space, tapTarget, type, useColors } from '@/theme/theme';

type Props = {
  initial: GlassInput;
  /** The item being edited, so its own barcode isn't reported as a duplicate. */
  itemId?: string;
  submitLabel: string;
  onSubmit: (fields: GlassFields, sizes: SheetSize[]) => Promise<void>;
  /** Called with what was on screen, so the caller can clean up photos taken but not saved. */
  onCancel: (current: GlassInput) => void;
};

/** What each field is called in the "fix these" line, so she knows where to look. */
const FIELD_NAMES: Partial<Record<keyof GlassInput, string>> = {
  color_name: 'the color name',
  coe: 'the COE',
  quantity: 'how much you have',
  barcode: 'the barcode',
  min_quantity: 'the reminder amount',
  cost: 'the price',
};
const ERROR_ORDER: (keyof GlassInput)[] = ['color_name', 'coe', 'quantity', 'barcode', 'min_quantity', 'cost'];
/** Fields that live under "More details", which opens when one of them needs fixing. */
const DETAIL_FIELDS: (keyof GlassInput)[] = ['barcode', 'min_quantity', 'cost'];

const COE_CHOICES: { value: Coe | null; label: string }[] = [
  { value: 90, label: 'COE 90' },
  { value: 96, label: 'COE 96' },
  { value: null, label: 'Not for fusing / not sure' },
];

export function GlassForm({ initial, itemId, submitLabel, onSubmit, onCancel }: Props) {
  const db = useSQLiteContext();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [input, setInput] = useState<GlassInput>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof GlassInput, string>>>({});
  const [saving, setSaving] = useState(false);
  const [usedMakers, setUsedMakers] = useState<string[]>([]);
  const [scanning, setScanning] = useState(false);
  // New glass shows only the basics; the rest is one tap away. Editing shows everything.
  const [showMore, setShowMore] = useState(Boolean(itemId));
  const scroller = useRef<ScrollViewInstance>(null);
  // Where each field sits, measured as it lays out, for scrolling to a mistake.
  const [positions] = useState<Partial<Record<keyof GlassInput | 'more', number>>>(() => ({}));
  const at = (key: keyof GlassInput | 'more') => ({
    onLayout: (e: { nativeEvent: { layout: { y: number } } }) => {
      positions[key] = e.nativeEvent.layout.y;
    },
  });

  useEffect(() => {
    listManufacturers(db).then(setUsedMakers).catch(() => {});
  }, [db]);

  const set = <K extends keyof GlassInput>(key: K, value: GlassInput[K]) => {
    setInput((prev) => ({ ...prev, [key]: value }));
    // Sizes and the plain count answer the same question, so either one clears its error.
    const clears: (keyof GlassInput)[] = key === 'sizes' ? ['sizes', 'quantity'] : [key];
    if (clears.some((k) => errors[k])) setErrors((prev) => ({ ...prev, ...Object.fromEntries(clears.map((k) => [k, undefined])) }));
  };

  // Once she picks a unit herself, changing the kind keeps it if it still fits.
  const [unitChosen, setUnitChosen] = useState(Boolean(itemId));
  const setKind = (kind: GlassKind) => {
    setInput((prev) => ({
      ...prev,
      kind,
      unit: unitChosen && UNITS_FOR_KIND[kind].includes(prev.unit) ? prev.unit : UNITS_FOR_KIND[kind][0],
    }));
    setErrors((prev) => ({ ...prev, coe: undefined }));
  };

  /** Fills in what the catalog knows. Stock, photos and notes are hers to add. */
  const fillFrom = (g: CatalogGlass) => {
    setInput((prev) => ({
      ...prev,
      color_name: g.name,
      manufacturer: g.maker,
      product_code: g.code,
      coe: g.coe,
      glass_type: prev.kind === 'sheet' || prev.kind === 'scrap' ? g.glassType : prev.glass_type,
      color_family: g.colorFamily,
    }));
    setErrors((prev) => ({ ...prev, color_name: undefined, coe: undefined }));
  };

  const makerSuggestions = useMemo(() => {
    const all = [...new Set([...usedMakers, ...MANUFACTURERS])];
    const typed = input.manufacturer.trim().toLowerCase();
    return all
      .filter((m) => m.toLowerCase() !== typed && (typed === '' || m.toLowerCase().startsWith(typed)))
      .slice(0, 8);
  }, [usedMakers, input.manufacturer]);

  /** Shows what needs fixing: opens More details if that's where it is, and scrolls to the first one. */
  const showErrors = (next: Partial<Record<keyof GlassInput, string>>) => {
    setErrors(next);
    const first = ERROR_ORDER.find((k) => next[k]);
    if (!first) return;
    const inDetails = DETAIL_FIELDS.includes(first);
    if (inDetails) setShowMore(true);
    // Wait a frame so More details has laid out before measuring.
    setTimeout(() => {
      const y = inDetails ? (positions.more ?? 0) + (positions[first] ?? 0) : positions[first];
      if (y !== undefined) scroller.current?.scrollTo({ y: Math.max(0, y - space.md), animated: true });
    }, inDetails ? 120 : 0);
    AccessibilityInfo.announceForAccessibility?.(next[first] ?? '');
  };

  const save = async () => {
    const result = validateGlassInput(input);
    if (!result.ok) {
      showErrors(result.errors);
      return;
    }
    setSaving(true);
    try {
      if (result.value.barcode) {
        const other = await glassWithBarcode(db, result.value.barcode, itemId);
        if (other) {
          showErrors({ barcode: `This barcode already belongs to ${other.color_name}.` });
          return;
        }
      }
      await onSubmit(result.value, result.sizes);
    } finally {
      setSaving(false);
    }
  };

  const errorNames = ERROR_ORDER.filter((k) => errors[k]).map((k) => FIELD_NAMES[k]);
  const detailSummary = [input.manufacturer.trim(), input.product_code.trim()].filter(Boolean).join(' ');
  const showsType = input.kind === 'sheet' || input.kind === 'scrap';
  const unitWord = UNIT_LABELS[input.kind === 'sheet' ? 'sheet' : input.unit].one;

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={scroller}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[styles.content, { paddingBottom: space.xl + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <Column style={styles.form}>
          {!itemId && <CatalogSearch onPick={fillFrom} />}

          <View>
            <Label>What is it?</Label>
            <ChipRow>
              {GLASS_KINDS.map((k) => (
                <Chip key={k.value} label={k.label} selected={input.kind === k.value} onPress={() => setKind(k.value)} />
              ))}
            </ChipRow>
          </View>

          <View {...at('color_name')}>
            <Field
              label="Color name"
              placeholder="Type the color, or look it up above"
              value={input.color_name}
              onChangeText={(t) => set('color_name', t)}
              error={errors.color_name}
              autoCapitalize="words"
            />
          </View>

          <View {...at('coe')}>
            <Label
              hint="Glass with different COEs can't be fused together. Stained glass that won't be fired doesn't need one."
              error={errors.coe}
            >
              COE
            </Label>
            <ChipRow>
              {COE_CHOICES.map((o) => (
                <Chip key={String(o.value)} label={o.label} selected={input.coe === o.value} onPress={() => set('coe', o.value)} />
              ))}
            </ChipRow>
          </View>

          {input.kind === 'sheet' ? (
            <View style={styles.group} {...at('quantity')}>
              <SizesEditor
                sizes={input.sizes}
                onChange={(next) => set('sizes', next)}
                error={input.sizes.some((x) => x.count > 0) ? undefined : errors.quantity}
              />
              {!input.sizes.some((x) => x.count > 0) && (
                <Field
                  label="Or just how many sheets"
                  hint="Use this if you'd rather not track sizes."
                  placeholder="Number of sheets"
                  value={input.quantity}
                  onChangeText={(t) => set('quantity', t)}
                  keyboardType="decimal-pad"
                />
              )}
            </View>
          ) : (
            <View style={styles.group} {...at('quantity')}>
              <Field
                label="How much do you have?"
                hint="Fractions work too, like 1/2 or 1 1/4."
                value={input.quantity}
                onChangeText={(t) => set('quantity', t)}
                error={errors.quantity}
                keyboardType="decimal-pad"
                selectTextOnFocus
              />
              <ChipRow>
                {UNITS_FOR_KIND[input.kind].map((u) => (
                  <Chip key={u} label={UNIT_LABELS[u].many} selected={input.unit === u} onPress={() => {
                    set('unit', u);
                    setUnitChosen(true);
                  }} />
                ))}
              </ChipRow>
            </View>
          )}

          <PhotoSlot
            label={input.kind === 'sheet' ? 'Photo of the sheet' : `Photo of the ${kindLabel(input.kind).toLowerCase()}`}
            uri={input.photo_uri}
            onChange={(u) => set('photo_uri', u)}
          />

          <Pressable
            onPress={() => setShowMore(!showMore)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showMore }}
            style={({ pressed }) => [styles.moreButton, { borderColor: c.border, backgroundColor: c.surface, opacity: pressed ? 0.8 : 1 }]}
          >
            <View style={styles.flex}>
              <Text style={[styles.moreTitle, { color: c.text }]}>{showMore ? 'Fewer details' : 'More details'}</Text>
              {!showMore && (
                <Text style={[styles.moreHint, { color: c.muted }]}>
                  {detailSummary ? `${detailSummary}. Also barcode, price, notes and more.` : 'Maker, code, barcode, price, notes and more. All optional.'}
                </Text>
              )}
            </View>
            <Ionicons name={showMore ? 'chevron-up' : 'chevron-down'} size={24} color={c.muted} />
          </Pressable>

          {showMore && (
            <View style={styles.more} {...at('more')}>
              <View style={styles.group}>
                <Field
                  label="Maker"
                  placeholder="Bullseye, Oceanside, Wissmach…"
                  value={input.manufacturer}
                  onChangeText={(t) => set('manufacturer', t)}
                  autoCapitalize="words"
                  autoCorrect={false}
                />
                {makerSuggestions.length > 0 && (
                  <ChipRow>
                    {makerSuggestions.map((m) => (
                      <Chip key={m} label={m} onPress={() => set('manufacturer', m)} />
                    ))}
                  </ChipRow>
                )}
              </View>

              <Field
                label="Product code"
                hint="Optional. The number on the label, like 001114."
                value={input.product_code}
                onChangeText={(t) => set('product_code', t)}
                autoCapitalize="characters"
                autoCorrect={false}
              />

              <View style={styles.group} {...at('barcode')}>
                <Field
                  label="Barcode"
                  hint="Optional. Scan the label once, and scanning it later brings this glass right up."
                  value={input.barcode}
                  onChangeText={(t) => set('barcode', t)}
                  error={errors.barcode}
                  keyboardType="number-pad"
                  autoCorrect={false}
                />
                <Button label={input.barcode ? 'Scan again' : 'Scan barcode'} variant="secondary" onPress={() => setScanning(true)} />
              </View>

              {showsType && (
                <View>
                  <Label>Type</Label>
                  <ChipRow>
                    {GLASS_TYPES.map((t) => (
                      <Chip
                        key={t.value}
                        label={t.label}
                        selected={input.glass_type === t.value}
                        onPress={() => set('glass_type', input.glass_type === t.value ? null : t.value)}
                      />
                    ))}
                  </ChipRow>
                </View>
              )}

              <View>
                <Label hint="Used for filtering. Pick the closest.">Color family</Label>
                <ChipRow>
                  {COLOR_FAMILIES.map((f) => (
                    <Chip
                      key={f.value}
                      label={f.label}
                      swatch={f.swatch}
                      selected={input.color_family === f.value}
                      onPress={() => set('color_family', input.color_family === f.value ? null : f.value)}
                    />
                  ))}
                </ChipRow>
              </View>

              <View {...at('min_quantity')}>
                <Field
                  label="Remind me when I'm down to"
                  hint={`Optional. At this many ${UNIT_LABELS[input.kind === 'sheet' ? 'sheet' : input.unit].many} or fewer, it goes on the shopping list.`}
                  placeholder="e.g. 1"
                  value={input.min_quantity}
                  onChangeText={(t) => set('min_quantity', t)}
                  error={errors.min_quantity}
                  keyboardType="decimal-pad"
                />
              </View>

              <View {...at('cost')}>
                <Field
                  label={`Price paid per ${unitWord}`}
                  hint="Optional. Used later to work out what a piece costs to make."
                  placeholder="0.00"
                  value={input.cost}
                  onChangeText={(t) => set('cost', t)}
                  error={errors.cost}
                  keyboardType="decimal-pad"
                />
              </View>

              {input.coe !== null && (
                <PhotoSlot
                  label="How it looks fired"
                  hint="Optional. Many colors change in the kiln."
                  uri={input.fired_photo_uri}
                  onChange={(u) => set('fired_photo_uri', u)}
                />
              )}

              <Field
                label="Notes"
                placeholder="Where it's stored, what it's good for, anything else"
                value={input.notes}
                onChangeText={(t) => set('notes', t)}
                multiline
              />

            </View>
          )}

          {errorNames.length > 0 && (
            <Text style={[styles.summary, { color: c.danger }]}>
              {`Please fix ${errorNames.length === 1 ? errorNames[0] : `${errorNames.slice(0, -1).join(', ')} and ${errorNames[errorNames.length - 1]}`}. It's marked in red above.`}
            </Text>
          )}
          <View style={styles.actions}>
            <Button label={saving ? 'Saving…' : submitLabel} onPress={save} disabled={saving} />
            <Button label="Cancel" variant="secondary" onPress={() => onCancel(input)} disabled={saving} />
          </View>
        </Column>
      </ScrollView>
      <Modal visible={scanning} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setScanning(false)}>
        <SafeAreaView style={[styles.flex, { backgroundColor: c.background }]}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Column style={styles.form}>
              <Text style={[styles.modalTitle, { color: c.text }]}>Scan barcode</Text>
              {scanning && (
                <BarcodeScanner
                  onCode={(code) => {
                    set('barcode', code);
                    setScanning(false);
                    // Some labels print the maker's code as the barcode.
                    const match = findByCode(code);
                    if (match.length === 1 && input.color_name.trim() === '') fillFrom(match[0]);
                  }}
                  onCancel={() => setScanning(false)}
                />
              )}
            </Column>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.md },
  form: { gap: space.lg },
  group: { gap: space.sm },
  summary: { fontSize: type.label, fontWeight: '700' },
  modalTitle: { fontSize: type.heading, fontWeight: '700' },
  actions: { gap: space.sm },
  moreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: tapTarget,
    padding: space.md,
    borderWidth: 1.5,
    borderRadius: 12,
  },
  moreTitle: { fontSize: type.body, fontWeight: '700' },
  moreHint: { fontSize: type.label, marginTop: 2 },
  more: { gap: space.lg },
});
