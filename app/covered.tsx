import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/components/useTheme';
import { COVERAGE } from '@/constants/coverage';
import { SITE_URL } from '@/lib/config';
import { pageMeta, toMetadata } from '@/utils/seo';

/** The page's title and description, written into its HTML when the website is built. */
export function generateMetadata() {
  return toMetadata(pageMeta('/covered'), SITE_URL);
}

/** Says plainly which sports and leagues are listed today and which are not, so nobody takes a gap for "no games". */
export default function CoveredScreen() {
  const t = useTheme();
  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">Our goal is every game in Ireland</Text>
      <Text style={[styles.lead, { color: t.muted }]}>Here’s what’s on Grassroots today.</Text>
      {COVERAGE.map((c) => (
        <View key={c.sport} style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={[styles.sport, { color: t.text }]} accessibilityRole="header">{c.sport}</Text>
          <Text style={[styles.text, { color: t.text }]}>{c.listed}</Text>
          {c.notYet ? (
            <Text style={[styles.text, { color: t.muted }]}><Text style={styles.bold}>Not yet:</Text> {c.notYet}</Text>
          ) : null}
        </View>
      ))}
      <Text style={[styles.ask, { color: t.text }]}>
        <Text style={styles.bold}>Is your league missing?</Text> Tell us where its fixtures are published.
      </Text>
      <Pressable
        onPress={() => router.push({ pathname: '/claim', params: { about: 'league' } })}
        accessibilityRole="button"
        style={[styles.button, { backgroundColor: t.tint }]}>
        <Text style={[styles.buttonText, { color: t.onTint }]}>Tell us about a league</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48 },
  title: { fontSize: 24, fontWeight: '800' },
  lead: { fontSize: 15, marginTop: 4, marginBottom: 8 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginTop: 8 },
  sport: { fontSize: 16, fontWeight: '800' },
  text: { fontSize: 14.5, lineHeight: 21, marginTop: 4 },
  bold: { fontWeight: '800' },
  ask: { fontSize: 15, lineHeight: 22, marginTop: 20 },
  button: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  buttonText: { fontSize: 17, fontWeight: '800' },
});
