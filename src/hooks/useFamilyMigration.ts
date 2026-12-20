import { useEffect } from 'react';
import { shareItemsWithFamily } from '@/lib/familyItems';
import { familyDisplayName } from '@/lib/firestoreFamilies';
import { useAuthStore } from '@/stores/authStore';
import { useFamilyStore } from '@/stores/familyStore';

/**
 * Shares all of the user's items with their family. Runs on every launch and
 * after joining. It is idempotent — items already correctly tagged are skipped —
 * so it is a no-op when nothing needs updating, and self-healing when schema
 * fields are added (e.g. createdByName on documents).
 *
 * It waits until the server confirmed the membership: the familyId saved on the
 * device may belong to a family the user was removed from in the meantime.
 *
 * Call once from root layout.
 */
export function useFamilyMigration(): void {
  const currentUser = useAuthStore((s) => s.currentUser);
  const uid = currentUser?.uid;
  const familyId = useFamilyStore((s) =>
    s.confirmedMembership && s.confirmedMembership.userId === uid
      ? s.confirmedMembership.familyId
      : null,
  );

  useEffect(() => {
    if (!familyId || !currentUser) return;
    shareItemsWithFamily(currentUser.uid, familyId, familyDisplayName(currentUser))
      .catch(() => { /* silent — will retry next launch */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [familyId, uid]);
}
