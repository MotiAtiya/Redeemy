import { useAuthStore } from '@/stores/authStore';
import { useFamilyStore } from '@/stores/familyStore';

/** An item can be deleted by whoever added it and by the family admin (as in firestore.rules). */
export function useCanDelete(item: { userId: string } | undefined): boolean {
  const currentUid = useAuthStore((s) => s.currentUser?.uid);
  const adminId = useFamilyStore((s) => s.family?.adminId);
  return !!item && !!currentUid && (item.userId === currentUid || adminId === currentUid);
}
