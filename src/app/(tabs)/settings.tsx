import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SyncSection } from '@/components/SyncSection';
import { Button, Column, Field } from '@/components/ui';
import { SETTING, countEverything, getPricing, getSetting, setSetting } from '@/db/settingsRepo';
import { parseMoney } from '@/domain/costing';
import { describeLastBackup } from '@/domain/backupFormat';
import { backupsSupported, restoreBackup, shareBackup } from '@/lib/backup';
import { dataChanged, onDataChanged } from '@/lib/dataChanged';
import { afterRestore } from '@/lib/sync/manager';
import { space, type, useColors } from '@/theme/theme';

type Counts = Awaited<ReturnType<typeof countEverything>>;

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const c = useColors();
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [busy, setBusy] = useState<null | 'saving' | 'restoring'>(null);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const load = useCallback(async () => {
    const [last, n] = await Promise.all([getSetting(db, SETTING.lastBackupAt), countEverything(db)]);
    setLastBackup(last);
    setCounts(n);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  // Counts change when her other device sends something.
  useEffect(() => onDataChanged(() => void load()), [load]);

  const save = async () => {
    setMessage(null);
    setBusy('saving');
    const r = await shareBackup(db);
    setBusy(null);
    setMessage(
      r.status === 'shared'
        ? { text: 'Backup made. Keep that file somewhere safe, like iCloud Drive.', good: true }
        : { text: r.message, good: false },
    );
    load();
  };

  const restore = async () => {
    setConfirmRestore(false);
    setMessage(null);
    setBusy('restoring');
    const r = await restoreBackup(db);
    setBusy(null);
    if (r.status === 'restored') {
      afterRestore().catch(() => {});
      const { glass, projects } = r.info.counts;
      setMessage({ text: `Restored: ${glass} glass and ${plural(projects, 'project')} from ${r.info.createdAt.slice(0, 10)}.`, good: true });
    } else if (r.status === 'failed') setMessage({ text: r.message, good: false });
    load();
  };

  const version = Constants.expoConfig?.version ?? '';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Column style={styles.stack}>
          <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
            Settings
          </Text>
          <Section title={`Your iPhone and iPad`}>
          <SyncSection />
        </Section>

        <Section title="Keep your work safe">
            <Text style={[styles.body, { color: c.text }]}>
              A backup is one file with everything in it: glass, supplies, projects and photos. Save it to iCloud Drive (“Save to Files”) or send it
              to Taylor. If this {deviceWord()} is ever lost or replaced, the backup brings it all back.
            </Text>
            <Text style={[styles.status, { color: c.text }]}>
              Last backup: <Text style={styles.bold}>{describeLastBackup(lastBackup, new Date())}</Text>
            </Text>
            {counts && (
              <Text style={[styles.small, { color: c.muted }]}>
                {`${counts.glass} glass · ${plural(counts.supplies, 'supply', 'supplies')} · ${plural(counts.projects, 'project')}`}
              </Text>
            )}
            {busy ? (
              <View style={styles.busy}>
                <ActivityIndicator color={c.accent} />
                <Text style={[styles.body, { color: c.text }]}>{busy === 'saving' ? 'Making the backup…' : 'Restoring…'}</Text>
              </View>
            ) : (
              <View style={styles.buttons}>
                <Button label="Save a backup" onPress={save} disabled={!backupsSupported} />
                <Button label="Restore from a backup" variant="secondary" onPress={() => setConfirmRestore(true)} disabled={!backupsSupported} />
              </View>
            )}
            {!backupsSupported && (
              <Text style={[styles.small, { color: c.muted }]}>
                Backups work in the iPhone and iPad app. This web preview keeps its data in this browser only.
              </Text>
            )}
            {message && (
              <Text style={[styles.body, styles.bold, { color: message.good ? c.coe90 : c.danger }]} accessibilityLiveRegion="polite">
                {message.text}
              </Text>
            )}
            <Text style={[styles.small, { color: c.muted }]}>
              The app also keeps a copy of your records on this {deviceWord()} every week and before each update, and the {deviceWord()}’s own iCloud
              backup includes your photos.
            </Text>
          </Section>

          <PricingSection />

        <Section title="Help">
            <Button label="Send Taylor a note" variant="secondary" onPress={() => router.push('/feedback')} />
            <Button label="Play the welcome again" variant="secondary" onPress={() => router.push('/welcome')} />
          </Section>

          <Text style={[styles.small, styles.center, { color: c.muted }]}>{`Katharos ${version}\nGreek for pure and clear, the word long tied to the name Kathryn.\nMade for Kathryn, with love, by Taylor.`}</Text>
        </Column>

        <Modal visible={confirmRestore} transparent animationType="fade" onRequestClose={() => setConfirmRestore(false)}>
          <View style={styles.backdrop}>
            <View style={[styles.dialog, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Text style={[styles.dialogTitle, { color: c.text }]}>Replace everything with a backup?</Text>
              <Text style={[styles.body, { color: c.text }]}>
                Everything in the app now is swapped for what’s in the backup you pick. What’s here now is saved first, so Taylor can bring it back if
                you pick the wrong file.
              </Text>
              <Button label="Choose a backup file" onPress={restore} />
              <Button label="Cancel" variant="secondary" onPress={() => setConfirmRestore(false)} />
            </View>
          </View>
        </Modal>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Her hourly rate and markup, used for "What it cost" on each project. */
function PricingSection() {
  const db = useSQLiteContext();
  const c = useColors();
  const [rate, setRate] = useState('');
  const [markup, setMarkup] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ rate?: string; markup?: string }>({});
  // True while she has typed something not yet saved, so a change from her other
  // device doesn't overwrite what she's in the middle of.
  const editing = useRef(false);

  const load = useCallback(() => {
    getPricing(db).then((p) => {
      if (editing.current) return;
      setRate(p.hourlyCents === null ? '' : String(p.hourlyCents / 100));
      setMarkup(p.markupPercent === null ? '' : String(p.markupPercent));
    });
  }, [db]);

  useFocusEffect(load);
  useEffect(() => onDataChanged(load), [load]);

  // Saves by itself a moment after she stops typing, and when she leaves the box, so
  // there's no Save button to forget. Mistakes are only pointed out once she leaves the box.
  const save = async (quiet = false) => {
    if (!editing.current) return;
    const r = parseMoney(rate);
    const m = markup.trim() === '' ? null : Number(markup.trim().replace(/%$/, ''));
    const next: typeof errors = {};
    if (r === undefined) next.rate = 'Enter an amount like 15 or 22.50, or leave it blank.';
    if (m !== null && !(Number.isFinite(m) && m >= 0)) next.markup = 'Enter a percent like 20, or leave it blank.';
    if (!quiet || Object.keys(next).length === 0) setErrors(next);
    if (Object.keys(next).length > 0) return;
    await setSetting(db, SETTING.hourlyRateCents, r === null || r === undefined ? '' : String(r));
    await setSetting(db, SETTING.markupPercent, m === null ? '' : String(m));
    editing.current = false;
    setSaved('Saved. Projects use these now.');
    dataChanged();
  };

  useEffect(() => {
    if (!editing.current) return;
    const t = setTimeout(() => void save(true), 1200);
    return () => clearTimeout(t);
    // save reads the latest rate and markup; it only needs to rerun when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rate, markup]);

  return (
    <Section title="Pricing">
      <Text style={[styles.body, { color: c.text }]}>Each project shows what it cost to make. These two numbers turn that into a price.</Text>
      <Field
        label="Your time, per hour"
        hint="Optional. Bench time on a project is counted at this rate."
        placeholder="e.g. 15"
        value={rate}
        onChangeText={(t) => {
          setRate(t);
          editing.current = true;
          setSaved(null);
        }}
        error={errors.rate}
        keyboardType="decimal-pad"
        onBlur={() => void save()}
      />
      <Field
        label="Add on top (%)"
        hint="Optional. For profit, the shop's cut, or show fees. 20 adds a fifth."
        placeholder="e.g. 20"
        value={markup}
        onChangeText={(t) => {
          setMarkup(t);
          editing.current = true;
          setSaved(null);
        }}
        error={errors.markup}
        keyboardType="decimal-pad"
        onBlur={() => void save()}
      />
      {saved && (
        <Text style={[styles.small, { color: c.text }]} accessibilityLiveRegion="polite">
          {saved}
        </Text>
      )}
    </Section>
  );
}

function deviceWord() {
  if (Platform.OS !== 'ios') return 'device';
  return Platform.isPad ? 'iPad' : 'iPhone';
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.section, { backgroundColor: c.surface, borderColor: c.border }]}>
      <Text style={[styles.sectionTitle, { color: c.text }]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: space.md, paddingBottom: space.xl },
  title: { fontSize: type.title, fontWeight: '700' },
  stack: { gap: space.lg },
  section: { borderWidth: 1, borderRadius: 16, padding: space.md, gap: space.md },
  sectionTitle: { fontSize: type.heading, fontWeight: '700' },
  body: { fontSize: type.body, lineHeight: type.body * 1.4 },
  status: { fontSize: type.body },
  bold: { fontWeight: '700' },
  small: { fontSize: type.small, lineHeight: type.small * 1.4 },
  center: { textAlign: 'center' },
  buttons: { gap: space.sm },
  busy: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: space.lg },
  dialog: { borderRadius: 16, borderWidth: 1, padding: space.lg, gap: space.md, maxWidth: 520, width: '100%', alignSelf: 'center' },
  dialogTitle: { fontSize: type.heading, fontWeight: '700' },
});

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
