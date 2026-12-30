/** Connected accounts: sign in to more, or disconnect one. The home screen has the same list without Disconnect. */

import { AccountsCard } from '@/components/marketing/accounts';
import { Body, MarketingScreen } from '@/components/marketing/ui';

export default function MarketingConnectScreen() {
  return (
    <MarketingScreen title="Your accounts">
      <AccountsCard manage />
      <Body small>To switch to a different account, disconnect it here, then sign in with the other one.</Body>
    </MarketingScreen>
  );
}
