import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Column } from '@/components/ui';
import { createProject } from '@/db/projectsRepo';
import { loadStash } from '@/db/stashRepo';
import { suggestionNotes, whatCanIMake, type Suggestion } from '@/domain/makeIdeas';
import { dataChanged } from '@/lib/dataChanged';
import { space, type, useColors } from '@/theme/theme';

/** Small projects she could start today with the glass she already has. */
export default function WhatCanIMakeScreen() {
  const db = useSQLiteContext();
  const c = useColors();
  const [ideas, setIdeas] = useState<Suggestion[] | null>(null);

  useEffect(() => {
    loadStash(db).then(({ glass, supplies }) => setIdeas(whatCanIMake(glass, supplies)));
  }, [db]);

  const start = async (s: Suggestion) => {
    const id = await createProject(db, { name: s.title, kind: s.kind, notes: suggestionNotes(s) });
    dataChanged();
    router.replace({ pathname: '/projects/[id]', params: { id } });
  };

  if (ideas === null) return null;

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <Column style={styles.pad}>
        {ideas.length === 0 ? (
          <View style={styles.empty}>
            <Text style={[styles.heading, { color: c.text }]}>Add some glass first</Text>
            <Text style={[styles.body, { color: c.muted }]}>
              Once your glass is in the inventory, including scrap, this page suggests small projects you could make with it today. For fused ideas it only ever pairs glass of the same COE.
            </Text>
            <Button label="Go to my glass" onPress={() => router.navigate('/')} />
          </View>
        ) : (
          <>
            <Text style={[styles.body, { color: c.muted }]}>
              Ideas that use the glass you have, scrap first. Fused ideas only mix glass of one COE.
            </Text>
            {ideas.map((s) => (
              <IdeaCard key={s.key} s={s} onStart={() => start(s)} />
            ))}
          </>
        )}
      </Column>
    </ScrollView>
  );
}

function IdeaCard({ s, onStart }: { s: Suggestion; onStart: () => void }) {
  const c = useColors();
  const coeColor = s.coe === 90 ? c.coe90 : c.coe96;
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
          {s.title}
        </Text>
        <View style={[styles.badge, { borderColor: s.coe ? coeColor : c.border }]}>
          <Text style={[styles.badgeText, { color: s.coe ? coeColor : c.muted }]}>{s.coe ? `COE ${s.coe}` : 'Stained'}</Text>
        </View>
      </View>
      <Text style={[styles.body, { color: c.text }]}>{s.blurb}</Text>
      {s.uses.length > 0 && (
        <View style={styles.list}>
          <Text style={[styles.label, { color: c.muted }]}>FROM YOUR GLASS</Text>
          {s.uses.map((u) => (
            <View key={u.id} style={styles.line}>
              <Ionicons name="ellipse" size={8} color={c.accent} style={styles.bullet} />
              <Text style={[styles.lineText, { color: c.text }]}>
                {u.label}
                {u.note ? <Text style={{ color: c.muted }}> · {u.note}</Text> : null}
              </Text>
            </View>
          ))}
        </View>
      )}
      {s.tips.length > 0 && (
        <View style={styles.list}>
          {s.tips.map((t) => (
            <View key={t} style={styles.line}>
              <Ionicons name="bulb-outline" size={18} color={c.accent} />
              <Text style={[styles.lineText, { color: c.muted }]}>{t}</Text>
            </View>
          ))}
        </View>
      )}
      <Button label="Start this project" onPress={onStart} accessibilityHint="Makes a new project with this list in its notes" />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: space.xl },
  pad: { padding: space.md, gap: space.md },
  empty: { gap: space.md, paddingTop: space.lg },
  heading: { fontSize: type.heading, fontWeight: '700' },
  body: { fontSize: type.body, lineHeight: type.body * 1.4 },
  card: { borderWidth: 1, borderRadius: 12, padding: space.md, gap: space.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  title: { flex: 1, fontSize: type.heading, fontWeight: '700' },
  badge: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: space.sm, paddingVertical: 2 },
  badgeText: { fontSize: type.small, fontWeight: '800' },
  list: { gap: space.xs },
  label: { fontSize: type.small, fontWeight: '800', letterSpacing: 0.8 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  bullet: { marginTop: 9 },
  lineText: { flex: 1, fontSize: type.label, lineHeight: type.label * 1.4 },
});
