import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Alert } from 'react-native';

import { DesktopShell } from '@/components/desktop-shell';
import { InactivityLock } from '@/components/inactivity-lock';
import { AccountingProvider } from '@/context/accounting-store';
import { AppointmentFormProvider } from '@/context/appointment-form';
import { AppointmentsProvider } from '@/context/appointments-store';
import { BusinessSettingsProvider } from '@/context/business-settings-store';
import { ClientsProvider } from '@/context/clients-store';
import { ExpensesProvider } from '@/context/expenses-store';
import { FeatureSetupProvider } from '@/context/feature-setup-store';
import { InventoryProvider } from '@/context/inventory-store';
import { InvoicesProvider } from '@/context/invoices-store';
import { PermissionsProvider, usePermissions } from '@/context/permissions-store';
import { ProductsProvider } from '@/context/products-store';
import { SalesProvider } from '@/context/sales-store';
import { ServicesProvider } from '@/context/services-store';
import { SMSProvider } from '@/context/sms-store';
import { StaffProvider } from '@/context/staff-store';
import { TimeOffProvider } from '@/context/time-off-store';
import { VendorProvider } from '@/context/vendor-store';
import { WorkingHoursProvider } from '@/context/working-hours-store';
import { useSession } from '@/context/session';
import { useCellFeatures } from '@/hooks/use-cell';
import { onReauthRequired, onTwoFactorRequired } from '@/lib/api-client';
import { clearSignOutNotice, INACTIVITY_SIGN_OUT_MESSAGE, REAUTH_SIGN_OUT_MESSAGE, setSignOutNotice } from '@/lib/sign-out-notice';

/**
 * Authenticated stack (owner or staff). Dashboard hub + feature screens.
 * Data stores (clients, services, appointments, staff, …) are scoped to the signed-in area.
 */

/**
 * Configures the permission session from the auth session: owners pass every
 * check; staff are gated by their permission map from GET /staff/me (cached per
 * uid for offline launches; missing key = denied).
 */
function SessionPermissionsConfig() {
  const { role, staff } = useSession();
  const { configureAsOwner, configureAsStaff, reset } = usePermissions();
  const permissions = staff?.permissions;
  useEffect(() => {
    if (role === 'owner') configureAsOwner();
    else if (role === 'staff') configureAsStaff(permissions ?? {});
    else reset();
  }, [role, permissions, configureAsOwner, configureAsStaff, reset]);
  return null;
}

/**
 * When any request is refused with `2fa_required` (the backend enforces
 * two-step sign-in on payments, payouts, tax, clients…), explain once and offer
 * the Security screen. Further refusals while the alert is up are ignored.
 */
function TwoFactorRequiredAlert() {
  const router = useRouter();
  const showing = useRef(false);
  useEffect(
    () =>
      onTwoFactorRequired(() => {
        if (showing.current) return;
        showing.current = true;
        const done = () => {
          showing.current = false;
        };
        Alert.alert(
          'Two-step sign-in required',
          'This part of ToolBelt needs a session that passed two-step sign-in. Set up an authenticator app in Security, then sign out and sign back in with your code.',
          [
            { text: 'Not Now', style: 'cancel', onPress: done },
            {
              text: 'Open Security',
              onPress: () => {
                done();
                router.push('/security');
              },
            },
          ],
          { cancelable: true, onDismiss: done },
        );
      }),
    [router],
  );
  return null;
}

/**
 * The health cell refuses a sign-in older than 12 hours (401
 * `reauth_required`): sign out at once and say why on the sign-in screen.
 */
function ReauthRequiredSignOut() {
  const { signOut } = useSession();
  useEffect(
    () =>
      onReauthRequired(() => {
        setSignOutNotice(REAUTH_SIGN_OUT_MESSAGE);
        signOut();
      }),
    [signOut],
  );
  return null;
}

/**
 * Health cell only (the cell's features include research): sign out after
 * 15 minutes without input (lib/inactivity.ts). Patient charts must not stay
 * open on a shared computer.
 */
function HealthInactivityLock({ children }: { children: ReactNode }) {
  const { signOut } = useSession();
  const { cell, has } = useCellFeatures();
  const onExpire = useCallback(() => {
    setSignOutNotice(INACTIVITY_SIGN_OUT_MESSAGE);
    signOut();
  }, [signOut]);
  return (
    <InactivityLock enabled={cell === 'health' && has('research')} onExpire={onExpire}>
      {children}
    </InactivityLock>
  );
}

export default function AppLayout() {
  // Signed back in: the "why you were signed out" notice has done its job.
  useEffect(() => clearSignOutNotice(), []);
  return (
    <PermissionsProvider>
    <BusinessSettingsProvider>
    <ClientsProvider>
      <ServicesProvider>
        <StaffProvider>
          <WorkingHoursProvider>
            <TimeOffProvider>
              <AccountingProvider>
                <ExpensesProvider>
                  <InvoicesProvider>
                    <ProductsProvider>
                      <SalesProvider>
                        <FeatureSetupProvider>
                          <InventoryProvider>
                            <SMSProvider>
                              <VendorProvider>
                                <AppointmentsProvider>
                                  <AppointmentFormProvider>
                                    <SessionPermissionsConfig />
                                    <TwoFactorRequiredAlert />
                                    <ReauthRequiredSignOut />
                                    <HealthInactivityLock>
                                      <DesktopShell>
                                        <Stack screenOptions={{ headerShown: false }} />
                                      </DesktopShell>
                                    </HealthInactivityLock>
                                  </AppointmentFormProvider>
                                </AppointmentsProvider>
                              </VendorProvider>
                            </SMSProvider>
                          </InventoryProvider>
                        </FeatureSetupProvider>
                      </SalesProvider>
                    </ProductsProvider>
                  </InvoicesProvider>
                </ExpensesProvider>
              </AccountingProvider>
            </TimeOffProvider>
          </WorkingHoursProvider>
        </StaffProvider>
      </ServicesProvider>
    </ClientsProvider>
    </BusinessSettingsProvider>
    </PermissionsProvider>
  );
}
