/**
 * Free trials need a verified email (an abuse guard on the backend). Shared by
 * the AI Texting trial and the Marketing trial.
 */

import { sendEmailVerification } from 'firebase/auth';
import { Alert } from 'react-native';

import { errorMessage } from '@/lib/api-client';
import { auth } from '@/lib/firebase';

/**
 * True when the email is verified. Re-reads the account first, since they may
 * have just clicked the link, and refreshes the ID token so the server sees the
 * new `email_verified` claim. Otherwise explains, and offers to resend the email.
 */
export async function ensureVerifiedEmail(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  if (!user.emailVerified) await user.reload();
  if (auth.currentUser?.emailVerified) {
    await auth.currentUser.getIdToken(true);
    return true;
  }
  promptToVerifyEmail();
  return false;
}

export function promptToVerifyEmail() {
  const user = auth.currentUser;
  if (!user) return;
  Alert.alert(
    'Verify your email first',
    `To start the free trial, open the verification email we sent to ${user.email ?? 'your inbox'}, tap the link, then come back and try again.`,
    [
      { text: 'OK', style: 'cancel' },
      {
        text: 'Resend email',
        onPress: () =>
          sendEmailVerification(user).then(
            () => Alert.alert('Email sent', 'Check your inbox (and spam folder) for the verification link.'),
            (err) => Alert.alert("Couldn't send the email", errorMessage(err, 'Please try again in a minute.')),
          ),
      },
    ],
  );
}
