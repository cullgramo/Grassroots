import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SaveButton } from '@/components/FixtureRow';
import { FixtureMap } from '@/components/FixtureMap';
import { PageMeta } from '@/components/PageMeta';
import { ShareFixture, ShareHeaderButton } from '@/components/ShareFixture';
import { SponsorSlot } from '@/components/SponsorSlot';
import { useTheme } from '@/components/useTheme';
import { getSport } from '@/constants/sports';
import { useApp } from '@/context/AppContext';
import { fixtureTitle, isPlaced, whereLabel } from '@/types/fixture';
import { timeLabel } from '@/utils/date';
import { fixtureMeta, searchable } from '@/utils/seo';
import { formatDistance } from '@/utils/distance';
import { isFlagged } from '@/lib/flags';
import { track } from '@/lib/track';
import { sourceNote } from '@/utils/sourceNote';
import { entryLabel, outboundTicketUrl, ticketLink, ticketSearchLink } from '@/utils/tickets';
import { directionsUrl } from '@/utils/share';
import { distanceTo } from '@/utils/filterFixtures';

function Row({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={[styles.row, { borderColor: t.border }]}>
      <Text style={[styles.rowLabel, { color: t.muted }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: t.text }]}>{value}</Text>
    </View>
  );
}

/** A team name that opens the club's page. */
function ClubLink({ name, group }: { name: string; group: string }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/club/[name]', params: { name, sport: group } })}
      accessibilityRole="link"
      accessibilityHint="Opens the club's page">
      <Text style={[styles.teams, { color: t.text }]}>{name}</Text>
    </Pressable>
  );
}

export default function FixtureScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { location, allFixtures, loadState, isStale, refresh } = useApp();
  const fixture = allFixtures.find((f) => f.id === id);

  useEffect(() => {
    if (fixture) track(fixture.id, 'view');
  }, [fixture?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // People have reported this game as wrong: shown as a warning, never hidden, since the reports may be mistaken.
  const [flagged, setFlagged] = useState(false);
  useEffect(() => {
    if (!fixture) return;
    let live = true;
    isFlagged(fixture.id).then((yes) => live && setFlagged(yes));
    return () => {
      live = false;
    };
  }, [fixture?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!fixture) {
    return (
      <View style={[styles.missing, { backgroundColor: t.background }]}>
        <Stack.Screen options={{ title: 'Fixture' }} />
        {loadState === 'loading' ? (
          <Text style={[styles.rowValue, { color: t.text }]}>Loading…</Text>
        ) : loadState === 'error' || isStale ? (
          // The list could not be fetched, so this may well still be on: say so and offer another try.
          <>
            <Text style={[styles.rowValue, { color: t.text }]}>Couldn’t load this fixture. Check your connection.</Text>
            <Pressable onPress={refresh} accessibilityRole="button" style={[styles.retry, { backgroundColor: t.tint }]}>
              <Text style={[styles.retryText, { color: t.onTint }]}>Try again</Text>
            </Pressable>
          </>
        ) : (
          <Text style={[styles.rowValue, { color: t.text }]}>This fixture is no longer listed.</Text>
        )}
      </View>
    );
  }

  const sport = getSport(fixture.sport);
  const note = sourceNote(fixture);
  const color = sport.color;
  const km = distanceTo(fixture, location);
  const date = new Date(fixture.startsAt).toLocaleDateString('en-IE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const tickets = ticketLink(fixture);
  const placed = isPlaced(fixture) ? fixture : null;
  // A saved copy of a page is not read each morning, so it must not say so.
  const rechecked = fixture.source?.endsWith('-snapshot') ? '' : ' We check again every morning.';

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{
          title: sport.name,
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ShareHeaderButton fixture={fixture} />
              <SaveButton fixture={fixture} size={26} />
            </View>
          ),
        }}
      />
      <PageMeta meta={fixtureMeta(fixture)} noindex={!searchable(fixture)} />

      {placed ? (
        <View style={styles.map}>
          <FixtureMap fixtures={[placed]} selectedId={placed.id} userLocation={location} interactive={false} />
        </View>
      ) : (
        <View style={styles.noMap}>
          <Text style={styles.noMapTitle}>{fixture.venue ? 'Not on the map yet' : 'Ground to be confirmed'}</Text>
          <Text style={styles.noMapText}>
            {fixture.venue ? `The ground is given as ${fixture.venue}, but we haven’t found where that is yet.` : `The league hasn’t named one yet.${rechecked}`}
          </Text>
        </View>
      )}

      <View style={styles.body}>
        <Text style={[styles.sport, { color }]}>
          {sport.name.toUpperCase()} · {fixture.level.toUpperCase()}
        </Text>
        {fixture.homeTeam && fixture.awayTeam ? (
          <>
            <ClubLink name={fixture.homeTeam} group={sport.group} />
            <Text style={[styles.versus, { color: t.muted }]}>v</Text>
            <ClubLink name={fixture.awayTeam} group={sport.group} />
          </>
        ) : (
          <Text style={[styles.teams, { color: t.text }]}>{fixtureTitle(fixture)}</Text>
        )}
        <Text style={[styles.competition, { color: t.muted }]}>{fixture.competition}</Text>

        {fixture.status === 'cancelled' || fixture.status === 'postponed' ? (
          <View style={styles.alert}>
            <Text style={styles.alertText}>
              {fixture.status === 'cancelled' ? 'This fixture has been cancelled.' : 'This fixture has been postponed.'}
            </Text>
          </View>
        ) : flagged ? (
          <View style={styles.warn} accessibilityRole="alert">
            <Text style={styles.warnText}>Reported as possibly wrong. Check with the club before you travel.</Text>
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
          <Row label="Date" value={date} />
          <Row label={sport.startWord} value={fixture.timeTbc ? 'To be confirmed' : timeLabel(fixture.startsAt)} />
          <Row label="Venue" value={!placed && !fixture.venue && fixture.county ? `To be confirmed, ${fixture.county}` : whereLabel(fixture)} />
          {fixture.venueUnconfirmed ? <Row label="Note" value="Home ground. Not confirmed by the league, so check before you travel." /> : null}
          {!placed ? <Row label="Note" value={fixture.homeTeam && fixture.awayTeam ? 'Check with either club before you travel.' : 'Check with the organiser before you travel.'} /> : null}
          {km != null ? <Row label="Distance" value={`${formatDistance(km)} away`} /> : null}
          <Row label="Entry" value={entryLabel(fixture)} />
        </View>

        {tickets ? (
          <Pressable
            onPress={() => {
              track(fixture.id, 'ticket');
              WebBrowser.openBrowserAsync(outboundTicketUrl(tickets));
            }}
            accessibilityRole="link"
            accessibilityHint={tickets.kind === 'search' ? 'Searches the web for tickets' : 'Opens the ticket seller'}
            style={[styles.primary, { backgroundColor: t.tint }]}>
            <Text style={[styles.primaryText, { color: t.onTint }]}>Get tickets</Text>
          </Pressable>
        ) : null}
        {tickets?.kind === 'search' ? (
          <Text style={[styles.hint, { color: t.muted }]}>No ticket link listed yet, so this searches the web.</Text>
        ) : null}
        {!tickets ? (
          <Text style={[styles.hint, { color: t.muted }]}>
            The source does not say whether tickets are needed. Check with the club or the competition.
          </Text>
        ) : null}
        {!tickets && fixture.level === 'Top level' ? (
          <Pressable
            onPress={() => {
              track(fixture.id, 'ticket');
              WebBrowser.openBrowserAsync(ticketSearchLink(fixture));
            }}
            accessibilityRole="link"
            accessibilityHint="Searches the web for tickets"
            style={[styles.secondary, { borderColor: t.tint }]}>
            <Text style={[styles.secondaryText, { color: t.tint }]}>Search for tickets</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => {
            if (!placed) return router.push({ pathname: '/report/[id]', params: { id: fixture.id, problem: 'ground' } });
            track(fixture.id, 'directions');
            Linking.openURL(directionsUrl(placed));
          }}
          accessibilityRole="link"
          style={[styles.primary, { backgroundColor: t.tint }]}>
          <Text style={[styles.primaryText, { color: t.onTint }]}>
            {placed ? 'Get directions' : fixture.venue ? 'Know where it is? Tell us' : 'Know the ground? Tell us'}
          </Text>
        </Pressable>
        {!placed && note?.url ? (
          <Pressable onPress={() => WebBrowser.openBrowserAsync(note.url!)} accessibilityRole="link" style={[styles.secondary, { borderColor: t.tint }]}>
            <Text style={[styles.secondaryText, { color: t.tint }]}>See where this was published</Text>
          </Pressable>
        ) : null}
        <ShareFixture fixture={fixture} />
        <SponsorSlot clubs={[fixture.homeTeam, fixture.awayTeam]} competition={fixture.competition} county={fixture.county} />
        {note ? (
          note.url ? (
            <Pressable onPress={() => WebBrowser.openBrowserAsync(note.url!)} accessibilityRole="link" accessibilityHint="Opens the page this fixture was read from">
              <Text style={[styles.source, { color: t.muted }]}>{note.text}. <Text style={{ textDecorationLine: 'underline' }}>See the original</Text></Text>
            </Pressable>
          ) : (
            <Text style={[styles.source, { color: t.muted }]}>{note.text}</Text>
          )
        ) : null}
        <Pressable
          onPress={() => router.push({ pathname: '/report/[id]', params: { id: fixture.id } })}
          accessibilityRole="button"
          accessibilityHint="Tell us if the time, ground or anything else is wrong"
          style={styles.reportLink}>
          <Text style={[styles.reportText, { color: t.muted }]}>Something wrong with this fixture? Tell us</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  reportLink: { alignItems: 'center', paddingVertical: 18, marginTop: 8 },
  reportText: { fontSize: 14, textDecorationLine: 'underline' },
  content: { paddingBottom: 32 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  retry: { minHeight: 44, borderRadius: 22, paddingHorizontal: 20, justifyContent: 'center' },
  retryText: { fontSize: 15, fontWeight: '800' },
  map: { height: 220 },
  noMap: { backgroundColor: '#fef3c7', paddingHorizontal: 16, paddingVertical: 18 },
  noMapTitle: { color: '#92400e', fontSize: 17, fontWeight: '800' },
  noMapText: { color: '#92400e', fontSize: 14, lineHeight: 20, marginTop: 2 },
  body: { padding: 16 },
  sport: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8 },
  teams: { fontSize: 28, fontWeight: '800' },
  versus: { fontSize: 15, fontWeight: '600', marginVertical: 2 },
  competition: { fontSize: 15, marginTop: 8 },
  card: { borderRadius: 16, borderWidth: 1, marginTop: 20, paddingHorizontal: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  rowLabel: { fontSize: 15 },
  rowValue: { fontSize: 15, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  primary: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  primaryText: { fontSize: 17, fontWeight: '800' },
  alert: { backgroundColor: '#fee2e2', borderRadius: 12, padding: 12, marginTop: 16 },
  alertText: { color: '#991b1b', fontSize: 15, fontWeight: '700' },
  warn: { backgroundColor: '#fef3c7', borderRadius: 12, padding: 12, marginTop: 16 },
  warnText: { color: '#92400e', fontSize: 15, fontWeight: '700' },
  source: { fontSize: 13, textAlign: 'center', marginTop: 18 },
  hint: { fontSize: 13, textAlign: 'center', marginTop: 8 },
  secondary: { minHeight: 52, borderRadius: 26, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  secondaryText: { fontSize: 17, fontWeight: '800' },
});
