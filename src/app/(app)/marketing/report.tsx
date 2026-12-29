/** What the free trial did, and adding money when that's open. */

import { useRouter } from 'expo-router';

import { TrialReportCards } from '@/components/marketing/trial-report-cards';
import { Loaded, MarketingScreen, Notice } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { useMarketingOverview, useMarketingRole, useTrialReport } from '@/hooks/use-marketing';
import type { TrialReport } from '@/lib/marketing';

export default function MarketingReport() {
  const report = useTrialReport();
  return (
    <MarketingScreen title="Your free trial">
      <Loaded query={report}>
        {({ report: r }) =>
          r ? (
            <Report report={r} />
          ) : (
            <Notice icon="chart.bar.fill" title="No trial to show" body="This business hasn’t had a Marketing trial." />
          )
        }
      </Loaded>
    </MarketingScreen>
  );
}

function Report({ report: r }: { report: TrialReport }) {
  const router = useRouter();
  const { isOwner } = useMarketingRole();
  const overview = useMarketingOverview();
  const canAdd = isOwner && overview.data?.funding.open === true;
  return (
    <>
      <TrialReportCards report={r} />
      {canAdd ? <ThemedButton title="Add money" onPress={() => router.push('/marketing/add-money')} /> : null}
    </>
  );
}
