import { StyleSheet, Text, View } from 'react-native';

import type { FixtureSection } from '@/utils/filterFixtures';
import { useTheme } from './useTheme';

/** The heading over a group of games in a list: a day and how many games, or a short card when there is something to explain. */
export function ListHeading({ section }: { section: FixtureSection }) {
  const t = useTheme();
  if (section.note) {
    return (
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[styles.cardTitle, { color: t.text }]} accessibilityRole="header">{section.title}</Text>
        <Text style={[styles.cardText, { color: t.muted }]}>{section.note}</Text>
      </View>
    );
  }
  return (
    <View style={[styles.row, { backgroundColor: t.background }]}>
      <Text style={[styles.title, { color: t.muted }]} numberOfLines={1}>{section.title.toUpperCase()}</Text>
      <Text style={[styles.count, { color: t.muted }]}>
        {section.data.length} {section.data.length === 1 ? 'fixture' : 'fixtures'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 8, paddingTop: 4, paddingBottom: 6 },
  title: { flexShrink: 1, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.7 },
  count: { fontSize: 11.5, fontWeight: '700' },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12, marginTop: 8, marginBottom: 8 },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  cardText: { fontSize: 13, lineHeight: 18, marginTop: 2 },
});
