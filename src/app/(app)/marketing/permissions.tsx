/** What ToolBelt may do without asking. Owner only. */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { setAutopilot, setMarketingPermissions } from '@/api/marketing';
import { ActionError, Body, Card, Loaded, MarketingScreen, Notice, ToggleRow } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { useMarketingAction, useMarketingOverview, useMarketingRole } from '@/hooks/use-marketing';
import {
  clampDiscount,
  MAX_DISCOUNT_PERCENT,
  MIN_DISCOUNT_PERCENT,
  type MarketingOverview,
  type MarketingPermissions,
} from '@/lib/marketing';

export default function MarketingPermissionsScreen() {
  const { isOwner } = useMarketingRole();
  const overview = useMarketingOverview(isOwner);
  return (
    <MarketingScreen title="What ToolBelt may do">
      {isOwner ? (
        <Loaded query={overview}>{(o) => <Permissions overview={o} />}</Loaded>
      ) : (
        <Notice icon="lock.fill" title="Ask the owner" body="Only the owner can change what ToolBelt does by itself." />
      )}
    </MarketingScreen>
  );
}

function Permissions({ overview }: { overview: MarketingOverview }) {
  const { run, busy, error } = useMarketingAction();
  // Shown at once while it saves. A failure goes back to what the server last said.
  const [autopilot, setLocalAutopilot] = useState(overview.autopilot);
  const [allowed, setAllowed] = useState(overview.permissions);

  const changeAutopilot = async (enabled: boolean) => {
    setLocalAutopilot(enabled);
    if (!(await run('autopilot', () => setAutopilot(enabled)))) setLocalAutopilot(!enabled);
  };
  const change = async (next: Partial<MarketingPermissions>) => {
    const before = allowed;
    setAllowed({ ...before, ...next });
    if (!(await run('permissions', () => setMarketingPermissions(next)))) setAllowed(before);
  };
  const step = (by: number) => void change({ maxDiscountPercent: clampDiscount(allowed.maxDiscountPercent + by) });
  const saving = busy !== null;

  return (
    <>
      <ActionError message={error} />
      <Card>
        <ToggleRow
          title="Run the weekly plan by itself"
          detail={
            autopilot
              ? `You see each week first. After ${overview.previewHours} hours it goes ahead, unless you change or stop it.`
              : 'Nothing goes out until someone approves it.'
          }
          value={autopilot}
          disabled={saving}
          onChange={(v) => void changeAutopilot(v)}
        />
      </Card>
      <Card title="Without asking you, ToolBelt may">
        <ToggleRow
          title="Email past clients"
          detail="Only clients who agreed to marketing emails."
          value={allowed.messagePastClients}
          disabled={saving}
          onChange={(v) => void change({ messagePastClients: v })}
        />
        <ToggleRow
          title="Reply to good reviews"
          detail="Reviews with 4 or 5 stars."
          value={allowed.replyGoodReviews}
          disabled={saving}
          onChange={(v) => void change({ replyGoodReviews: v })}
        />
        <ToggleRow
          title="Move money between ads"
          detail="Toward the ads that bring bookings. It never spends more than you put in."
          value={allowed.moveMoney}
          disabled={saving}
          onChange={(v) => void change({ moveMoney: v })}
        />
        <ToggleRow
          title="Offer small discounts"
          detail="You honor any discount that goes out."
          value={allowed.smallDiscounts}
          disabled={saving}
          onChange={(v) => void change({ smallDiscounts: v })}
        />
        {allowed.smallDiscounts ? (
          <View style={styles.discount}>
            <View style={styles.flex}>
              <Body strong>{`Up to ${allowed.maxDiscountPercent}% off`}</Body>
              <Body small>{`Between ${MIN_DISCOUNT_PERCENT}% and ${MAX_DISCOUNT_PERCENT}%`}</Body>
            </View>
            <ThemedButton title="Less" kind="quiet" disabled={saving || allowed.maxDiscountPercent <= MIN_DISCOUNT_PERCENT} onPress={() => step(-5)} />
            <ThemedButton title="More" kind="quiet" disabled={saving || allowed.maxDiscountPercent >= MAX_DISCOUNT_PERCENT} onPress={() => step(5)} />
          </View>
        ) : null}
      </Card>
      <Card title="Always asks you">
        <Body>Replies to reviews with 1 to 3 stars, and any bigger discount or special offer.</Body>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  discount: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
