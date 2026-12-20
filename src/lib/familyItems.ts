import {
  migrateCreditsToFamily,
  migrateCreditsFromFamily,
} from './firestoreCredits';
import {
  migrateSubscriptionsToFamily,
  migrateSubscriptionsFromFamily,
} from './firestoreSubscriptions';
import {
  migrateWarrantiesToFamily,
  migrateWarrantiesFromFamily,
} from './firestoreWarranties';
import {
  migrateOccasionsToFamily,
  migrateOccasionsFromFamily,
} from './firestoreOccasions';
import {
  migrateDocumentsToFamily,
  migrateDocumentsFromFamily,
} from './firestoreDocuments';

/** Shares every item the user owns, in all five features, with the family. Idempotent. */
export async function shareItemsWithFamily(
  userId: string,
  familyId: string,
  displayName: string,
): Promise<void> {
  await Promise.all([
    migrateCreditsToFamily(userId, familyId, displayName),
    migrateSubscriptionsToFamily(userId, familyId, displayName),
    migrateWarrantiesToFamily(userId, familyId, displayName),
    migrateOccasionsToFamily(userId, familyId, displayName),
    migrateDocumentsToFamily(userId, familyId, displayName),
  ]);
}

/** Takes every item the user owns out of the family; the items stay with the user. */
export async function unshareItemsFromFamily(userId: string, familyId: string): Promise<void> {
  await Promise.all([
    migrateCreditsFromFamily(userId, familyId),
    migrateSubscriptionsFromFamily(userId, familyId),
    migrateWarrantiesFromFamily(userId, familyId),
    migrateOccasionsFromFamily(userId, familyId),
    migrateDocumentsFromFamily(userId, familyId),
  ]);
}
