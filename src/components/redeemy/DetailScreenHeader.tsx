import { useTranslation } from 'react-i18next';
import { IconButton } from './IconButton';
import { ScreenHeader } from './ScreenHeader';

interface Props {
  title: string;
  onBack: () => void;
  onMenu: () => void;
}

export function DetailScreenHeader({ title, onBack, onMenu }: Props) {
  const { t } = useTranslation();
  return (
    <ScreenHeader
      title={title}
      onBack={onBack}
      actions={
        <IconButton icon="ellipsis-horizontal" label={t('common.moreActions')} size={22} onPress={onMenu} aria-haspopup="menu" />
      }
    />
  );
}
