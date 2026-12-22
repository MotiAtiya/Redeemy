import { useAuthStore } from '@/stores/authStore';
import { useFamilyStore } from '@/stores/familyStore';
import { useOccasionList } from '@/stores/occasionListsStore';

/**
 * An item can be deleted by whoever added it, and by the admin of the family
 * or of the shared list it is in (as in firestore.rules).
 */
export function useCanDelete(item: { userId: string; listId?: string } | undefined): boolean {
  const currentUid = useAuthStore((s) => s.currentUser?.uid);
  const familyAdminId = useFamilyStore((s) => s.family?.adminId);
  const listAdminId = useOccasionList(item?.listId)?.adminId;
  if (!item || !currentUid) return false;
  if (item.userId === currentUid) return true;
  return item.listId ? listAdminId === currentUid : familyAdminId === currentUid;
}
