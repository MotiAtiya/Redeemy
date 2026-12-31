import { useMemo } from 'react';
import { NO_ITEMS } from '@/lib/reminders/upcoming';
import type { ReminderItems } from '@/lib/reminders/computeReminders';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import type { Credit } from '@/types/creditTypes';
import type { Document } from '@/types/documentTypes';
import type { Occasion } from '@/types/occasionTypes';
import type { Subscription } from '@/types/subscriptionTypes';

export type SavedItem =
  | { kind: 'document'; item: Document }
  | { kind: 'credit'; item: Credit }
  | { kind: 'subscription'; item: Subscription }
  | { kind: 'occasion'; item: Occasion };

/** Where a quick item went. */
export interface Saved {
  kind: SavedItem['kind'];
  id: string;
}

/** The saved items as they are now in the stores, so a date added afterwards shows at once. */
export function useSavedItems(saved: Record<string, Saved>) {
  const documents = useDocumentsStore((s) => s.documents);
  const credits = useCreditsStore((s) => s.credits);
  const subscriptions = useSubscriptionsStore((s) => s.subscriptions);
  const occasions = useOccasionsStore((s) => s.occasions);

  return useMemo(() => {
    const byId = <T extends { id: string }>(list: T[], id: string) => list.find((item) => item.id === id);
    const found: Record<string, SavedItem> = {};
    for (const [quickId, { kind, id }] of Object.entries(saved)) {
      const item = byId<{ id: string }>({ document: documents, credit: credits, subscription: subscriptions, occasion: occasions }[kind], id);
      if (item) found[quickId] = { kind, item } as SavedItem;
    }
    const of = <K extends SavedItem['kind']>(kind: K) =>
      Object.values(found).filter((f) => f.kind === kind).map((f) => f.item) as Extract<SavedItem, { kind: K }>['item'][];
    const lists: ReminderItems = {
      ...NO_ITEMS,
      documents: of('document'),
      credits: of('credit'),
      subscriptions: of('subscription'),
      occasions: of('occasion'),
    };
    return { lists, itemOf: (quickId: string): SavedItem | undefined => found[quickId] };
  }, [saved, documents, credits, subscriptions, occasions]);
}
