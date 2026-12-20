import { I18nManager, Platform, Switch, type SwitchProps } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';

const IS_WEB = Platform.OS === 'web';

// react-native-web has its own prop for the thumb of a switch that is on.
const WEB_PROPS = IS_WEB ? { activeThumbColor: '#FFFFFF' } : {};

type Props = Pick<SwitchProps, 'value' | 'onValueChange' | 'disabled' | 'accessibilityLabel'>;

/** The app's themed on/off switch, mirrored for Hebrew on every platform. */
export function AppSwitch(props: Props) {
  const colors = useAppTheme();
  return (
    <Switch
      {...props}
      {...WEB_PROPS}
      style={{ transform: [{ scaleX: Platform.OS === 'ios' && I18nManager.isRTL ? -1 : 1 }] }}
      trackColor={{ false: IS_WEB ? colors.iconInactive : colors.separator, true: colors.primary }}
      thumbColor="#FFFFFF"
    />
  );
}
