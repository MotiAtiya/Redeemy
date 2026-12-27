import { createContext, useContext } from 'react';
import { router, type Href } from 'expo-router';

/**
 * Where a list is drawn. On its own (a phone, a tab) an item opens as a new
 * screen. Beside an item on a desktop window (MasterDetail) the list is a pane:
 * it marks the open item, and another item takes that one's place.
 */
export interface ListPane {
  pane: boolean;
  selectedId: string | null;
  /** Opens an item's screen. */
  open: (href: Href) => void;
}

export const ListPaneContext = createContext<ListPane>({
  pane: false,
  selectedId: null,
  open: (href) => router.push(href),
});

export function useListPane(): ListPane {
  return useContext(ListPaneContext);
}

/** Whether the card being drawn is the item open beside its list. Set by ListScreen, read by BaseCard. */
export const CardSelectedContext = createContext(false);
