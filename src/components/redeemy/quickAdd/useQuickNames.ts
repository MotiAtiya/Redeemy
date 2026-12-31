import { useTranslation } from 'react-i18next';
import { providerLabel, type QuickAnswer, type QuickItem } from '@/lib/quickStart';

/** What quick add calls its items. */
export function useQuickNames() {
  const { t, i18n } = useTranslation();

  function itemName(item: QuickItem): string {
    switch (item.kind) {
      case 'document': return t(`documents.types.${item.type}`);
      case 'group': return t(`quickAdd.groups.${item.group.id}.label`);
      case 'service': return item.name;
      case 'birthday': return t('quickAdd.birthday');
      case 'credit': return t('quickAdd.credit');
    }
  }

  /** The name a subscription is saved with, e.g. "HOT Internet". Null for the other kinds, or before a provider is picked. */
  function serviceName(item: QuickItem, answer: QuickAnswer): string | null {
    if (item.kind === 'service') return item.name;
    if (item.kind !== 'group' || answer.provider === null) return null;
    return t(`quickAdd.groups.${item.group.id}.name`, { provider: providerLabel(item.group.providers[answer.provider], i18n.language) });
  }

  return { itemName, serviceName };
}
