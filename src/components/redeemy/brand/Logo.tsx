import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { useAppTheme } from '@/hooks/useAppTheme';
import { CHECK, PERFORATION, TICKET, TILT } from './ticket';
import { WORDMARK, WORDMARK_HEIGHT, WORDMARK_WIDTH } from './wordmark';

interface TicketProps {
  size: number;
  /** What shows through the ✓ and the perforation: the colour behind the ticket. */
  holeColor?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * The logo's ticket on its own, without the app icon's tile: brand colour
 * (teal, night teal in dark), the ✓ and perforation cut out. The drawing
 * fills only the middle of its box (about 22–78 of 100 high).
 */
export function LogoTicket({ size, holeColor, style }: TicketProps) {
  const colors = useAppTheme();
  const hole = holeColor ?? colors.background;
  return (
    <View style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <G transform={TILT}>
          <Path d={TICKET} fill={colors.primary} />
          <Path d={PERFORATION} fill="none" stroke={hole} strokeWidth={2.5} strokeDasharray="3 3.5" strokeLinecap="round" />
          <Path d={CHECK} fill="none" stroke={hole} strokeWidth={6.5} strokeLinecap="round" strokeLinejoin="round" />
        </G>
      </Svg>
    </View>
  );
}

interface WordmarkProps {
  /** The size the name would have as text; the drawing is 0.9 of it high. */
  fontSize: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

/** "Redeemy" in the brand's Rubik Bold, as a drawing. */
export function Wordmark({ fontSize, color, style }: WordmarkProps) {
  const colors = useAppTheme();
  const height = fontSize * (WORDMARK_HEIGHT / 100);
  const width = fontSize * (WORDMARK_WIDTH / 100);
  return (
    <View style={style} accessible accessibilityRole="image" accessibilityLabel="Redeemy">
      <Svg width={width} height={height} viewBox={`0 0 ${WORDMARK_WIDTH} ${WORDMARK_HEIGHT}`}>
        <Path d={WORDMARK} fill={color ?? colors.textPrimary} />
      </Svg>
    </View>
  );
}
