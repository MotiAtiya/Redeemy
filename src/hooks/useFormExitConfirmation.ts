import { useNavigation } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useBrowserExitGuard } from '@/hooks/useBrowserExitGuard';

/**
 * Intercepts hardware back / swipe-back navigation while a form has unsaved data
 * (in a browser also its back button, refresh and closing the tab).
 * Shows a confirmation alert; the user can either stay or confirm exit.
 *
 * Pass `false` while submitting so router.back() after a successful save
 * doesn't trigger the alert.
 */
export function useFormExitConfirmation(shouldPrevent: boolean) {
  const navigation = useNavigation();
  const { t } = useTranslation();

  function confirmExit(leave: () => void, stay?: () => void) {
    Alert.alert(
      t('common.exitForm.title'),
      t('common.exitForm.message'),
      [
        { text: t('common.cancel'), style: 'cancel', onPress: stay },
        { text: t('common.exitForm.confirm'), style: 'destructive', onPress: leave },
      ],
    );
  }

  const { isLeaving } = useBrowserExitGuard(shouldPrevent, confirmExit);

  usePreventRemove(shouldPrevent, ({ data }) => {
    const leave = () => navigation.dispatch(data.action);
    if (isLeaving.current) {
      leave(); // Already confirmed.
    } else {
      confirmExit(leave);
    }
  });
}
