import { Redirect } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/components/useTheme';
import { LEGAL, legalReady, privacySections } from '@/constants/legal';
import { SITE_URL } from '@/lib/config';
import { pageMeta, toMetadata } from '@/utils/seo';

/** The page's title and description, written into its HTML when the website is built. */
export function generateMetadata() {
  return toMetadata(pageMeta('/privacy'), SITE_URL);
}

/** The privacy notice. Hidden until the owner's name and contact address are filled in (constants/legal.ts). */
export default function PrivacyScreen() {
  const t = useTheme();
  if (!legalReady()) return <Redirect href="/" />;
  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
      {privacySections().map((s) => (
        <View key={s.heading} style={styles.section}>
          <Text style={[styles.heading, { color: t.text }]} accessibilityRole="header">{s.heading}</Text>
          <Text style={[styles.body, { color: t.text }]}>{s.body}</Text>
        </View>
      ))}
      <Text style={[styles.updated, { color: t.muted }]}>Last updated {LEGAL.updated}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  section: { marginBottom: 20 },
  heading: { fontSize: 18, fontWeight: '800', marginBottom: 6 },
  body: { fontSize: 15, lineHeight: 22 },
  updated: { fontSize: 13, marginTop: 8 },
});
