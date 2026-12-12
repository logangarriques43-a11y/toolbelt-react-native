/**
 * Turn a Firebase uid from a research record (settings changes, hold
 * history) into "you", a staff member's name or "the owner".
 */

import { useMemo } from 'react';

import { useSession } from '@/context/session';
import { useStaff } from '@/context/staff-store';
import { changedByLabel, type ChangedByContext } from '@/lib/research-safety';

export function useChangedBy(): { ctx: ChangedByContext; nameOf: (uid: string) => string } {
  const { uid, role, staff: self } = useSession();
  const { staff } = useStaff();
  return useMemo(() => {
    const ctx: ChangedByContext = {
      selfUid: uid,
      ownerUid: role === 'owner' ? uid : (self?.businessOwnerUid ?? null),
      staff: staff.map((s) => ({ firebaseUid: s.firebaseUid ?? null, name: s.name })),
    };
    return { ctx, nameOf: (u: string) => changedByLabel(u, ctx) };
  }, [uid, role, self?.businessOwnerUid, staff]);
}
