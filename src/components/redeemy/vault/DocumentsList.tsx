import { useMemo, type ReactNode } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { DocumentCard } from '@/components/redeemy/DocumentCard';
import { ListScreen } from '@/components/redeemy/ListScreen';
import { DOCUMENT_CATEGORIES, documentTypeInfo, documentTypeOrder } from '@/constants/documentTypes';
import { useListFilter } from '@/hooks/useListFilter';
import { getDocumentExpirationDate, getDocumentTypeLabel } from '@/lib/documentUtils';
import { matchesSearch } from '@/lib/search';
import { useDocumentsStore } from '@/stores/documentsStore';
import type { Document } from '@/types/documentTypes';
import { useListPane } from '@/components/redeemy/ListPane';
import { useListViewState } from '@/stores/listViewStore';

type SortKey = 'expiration' | 'name' | 'type';

const expiryTime = (doc: Document) => getDocumentExpirationDate(doc)?.getTime() ?? Number.MAX_VALUE;

const COMPARE: Record<SortKey, (a: Document, b: Document) => number> = {
  expiration: (a, b) => expiryTime(a) - expiryTime(b),
  name: (a, b) => a.ownerName.localeCompare(b.ownerName, 'he'),
  type: (a, b) => documentTypeOrder(a.type) - documentTypeOrder(b.type),
};

/** Documents in the vault. `top` sits under the title (the vault's switch). */
export function DocumentsList({ title, top }: { title?: string; top?: ReactNode }) {
  const router = useRouter();
  const { t } = useTranslation();
  const { open } = useListPane();
  const documents = useDocumentsStore((s) => s.documents);
  const isLoading = useDocumentsStore((s) => s.isLoading);
  const [sortKey, setSortKey] = useListViewState<SortKey>('documents.sort', 'expiration');
  const [searchQuery, setSearchQuery] = useListViewState('documents.search', '');

  // Filter by category: with this many types, a chip per type would be too many
  const categories = useMemo(
    () => DOCUMENT_CATEGORIES.map((option) => option.category)
      .filter((category) => documents.some((d) => documentTypeInfo(d.type).category === category)),
    [documents],
  );
  const [category, toggleCategory] = useListFilter('documents.category', categories);
  const items = useMemo(
    () => documents
      .filter((d) =>
        (!category || documentTypeInfo(d.type).category === category) &&
        matchesSearch(searchQuery, [d.ownerName, getDocumentTypeLabel(d, t), d.typeDetail, d.insurer, d.notes, ...(d.files ?? []).map((f) => f.name)]))
      .sort(COMPARE[sortKey]),
    [documents, searchQuery, category, sortKey, t],
  );

  return (
    <ListScreen
      features={['documents']}
      title={title ?? t('documents.title')}
      top={top}
      sort={{
        options: [
          { key: 'expiration', label: t('documents.sort.expiration') },
          { key: 'name', label: t('documents.sort.name') },
          { key: 'type', label: t('documents.sort.type') },
        ],
        selected: sortKey,
        onSelect: setSortKey,
      }}
      search={{ value: searchQuery, onChange: setSearchQuery, placeholder: t('documents.search') }}
      filter={{
        values: categories,
        selected: category,
        toggle: toggleCategory,
        labelFor: (value) => t(`documents.categories.${value}`),
        allLabel: t('documents.filter.all'),
      }}
      items={items}
      renderItem={(document) => <DocumentCard document={document} onPress={() => open(`/document/${document.id}`)} />}
      isLoading={isLoading}
      hasItems={documents.length > 0}
      noResults={t('documents.noResults')}
      empty={{
        illustration: 'documents',
        title: t('documents.empty.title'),
        subtitle: t('documents.empty.subtitle'),
        action: t('documents.empty.action'),
      }}
      onAdd={() => router.push('/add-document')}
    />
  );
}
