/** The free trial in numbers, and an estimate with ads only when the server has enough to base one on. */

import { StyleSheet, View } from 'react-native';

import { Body, Card } from '@/components/marketing/ui';
import { centsMoney, shortCentsMoney } from '@/lib/compact-money';
import { count, friendlyDay, type TrialReport } from '@/lib/marketing';

export function TrialReportCards({ report: r }: { report: TrialReport }) {
  const rows: [string, string][] = [
    ['Visits to your booking page', String(r.visits)],
    ['Bookings', String(r.bookings)],
    ['Worth, at your listed prices', centsMoney(r.bookedValueCents)],
    ['Posts that went out', String(r.postsPublished)],
    ['Emails to past clients', String(r.winbackEmails)],
    ['Review requests', String(r.reviewRequests)],
  ];
  const e = r.estimate;
  return (
    <>
      <Card title={r.ended ? 'What your trial did' : 'Your trial so far'}>
        <Body small>{`${friendlyDay(r.from)} to ${friendlyDay(r.to)}`}</Body>
        {rows.map(([name, value]) => (
          <View key={name} style={styles.row}>
            <View style={styles.flex}>
              <Body>{name}</Body>
            </View>
            <Body strong>{value}</Body>
          </View>
        ))}
        <Body small>Visits and bookings are the ones that came from your marketing.</Body>
      </Card>
      {e ? (
        <Card title="With ads">
          <Body>
            {`Other businesses that put ${shortCentsMoney(e.amountCents)} in saw ${
              e.lowBookings === e.highBookings ? `about ${count(e.highBookings, 'booking')}` : `about ${e.lowBookings} to ${count(e.highBookings, 'booking')}`
            }.`}
          </Body>
          <Body small>{`An estimate from ${count(e.businesses, 'other business', 'other businesses')}, not a promise. Yours may be higher, lower or none.`}</Body>
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
});
