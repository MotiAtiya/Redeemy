import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { AppColors } from '@/constants/colors';
import { CHECK, PERFORATION, TICKET, TICKET_MAIN, TICKET_STUB, TILT } from './ticket';

export type IllustrationName = 'home' | 'credits' | 'subscriptions' | 'occasions' | 'warranties' | 'documents' | 'history';

interface Props {
  name: IllustrationName;
  size?: number;
}

/**
 * The drawing of an empty list: one shape in the brand colour, tilted like the
 * logo's ticket, with details in the colour that goes on it. The ✓ is only in
 * credits; amber only inside a shape. Brand kit, "איורים".
 */
export function Illustration({ name, size = 120 }: Props) {
  const colors = useAppTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Circle cx={60} cy={60} r={56} fill={colors.primarySurface} />
      {DRAWINGS[name](colors)}
    </Svg>
  );
}

const PAGE = 'M41 26H69L84 41V89A5 5 0 0 1 79 94H41A5 5 0 0 1 36 89V31A5 5 0 0 1 41 26Z';
const HEART = 'M0 7C-6 3 -10 -1 -10 -5A5 5 0 0 1 0 -7A5 5 0 0 1 10 -5C10 -1 6 3 0 7Z';
const SHIELD = 'M60 25.8L88.6 36.2V59.6C88.6 77.8 73 88.2 60 93.4C47 88.2 31.4 77.8 31.4 59.6V36.2Z';
const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const DRAWINGS: Record<IllustrationName, (c: AppColors) => React.ReactElement> = {
  home: (c) => (
    <G transform="rotate(-8 60 62)">
      <Rect x={30} y={34} width={60} height={56} rx={9} fill={c.primary} />
      <Rect x={42} y={27} width={6} height={14} rx={3} fill={c.brandRing} />
      <Rect x={72} y={27} width={6} height={14} rx={3} fill={c.brandRing} />
      {[39, 55, 71].flatMap((x) => [52, 68].map((y) => (
        <Rect key={`${x}-${y}`} x={x} y={y} width={10} height={10} rx={3} fill={x === 71 && y === 52 ? c.brandAccent : c.onPrimary} />
      )))}
    </G>
  ),
  credits: (c) => (
    <G transform={`translate(10 10) ${TILT}`}>
      <Path d={TICKET} fill={c.primary} />
      <Path d={PERFORATION} {...line} stroke={c.onPrimary} strokeWidth={2.5} strokeDasharray="3 3.5" />
      <Path d={CHECK} {...line} stroke={c.onPrimary} strokeWidth={6.5} />
    </G>
  ),
  subscriptions: (c) => (
    <>
      <G transform="rotate(-10 60 60)">
        <Rect x={22} y={36} width={66} height={44} rx={7} fill={c.primary} />
        <Rect x={22} y={46} width={66} height={9} fill={c.brandDeep} />
        <Path d="M31 69H47" {...line} stroke={c.onPrimary} strokeWidth={4.5} />
      </G>
      <Circle cx={82} cy={80} r={18} fill={c.onPrimary} stroke={c.primarySurface} strokeWidth={4} />
      <Path d="M90.5 80A8.5 8.5 0 1 1 85.82 72.39" {...line} stroke={c.primary} strokeWidth={3.2} />
      <Path d="M90.39 75.03L84.41 75.83L88.09 69.45Z" fill={c.primary} stroke={c.primary} strokeWidth={1.5} strokeLinejoin="round" />
    </>
  ),
  occasions: (c) => (
    <G transform="rotate(-8 60 60)">
      <Rect x={30} y={34} width={60} height={56} rx={9} fill={c.primary} />
      <Path d="M30 43A9 9 0 0 1 39 34H81A9 9 0 0 1 90 43V50H30Z" fill={c.brandDeep} />
      <Rect x={42} y={27} width={6} height={14} rx={3} fill={c.brandRing} />
      <Rect x={72} y={27} width={6} height={14} rx={3} fill={c.brandRing} />
      <Path d={HEART} transform="translate(60 69) scale(1.5)" fill={c.onPrimary} stroke={c.onPrimary} strokeWidth={1} strokeLinejoin="round" />
    </G>
  ),
  warranties: (c) => (
    <G transform="rotate(-6 60 60)">
      <Path d={SHIELD} fill={c.primary} />
      <Path d="M52 72L65 59" {...line} stroke={c.onPrimary} strokeWidth={6.5} />
      <Circle cx={68} cy={56} r={7.5} fill={c.onPrimary} />
      <Circle cx={71.5} cy={52.5} r={3.6} fill={c.primary} />
    </G>
  ),
  documents: (c) => (
    <G transform="rotate(-12 60 60)">
      <Path d={PAGE} fill={c.brandSoft} transform="translate(9 -5) rotate(8 60 60)" />
      <Path d={PAGE} fill={c.primary} />
      <Path d="M69 26V36A5 5 0 0 0 74 41H84Z" fill={c.brandSoft} />
      {[56, 67].map((y) => <Path key={y} d={`M45 ${y}H75`} {...line} stroke={c.onPrimary} strokeWidth={4.5} />)}
      <Path d="M45 78H64" {...line} stroke={c.onPrimary} strokeWidth={4.5} />
    </G>
  ),
  history: (c) => (
    <>
      <G transform={`translate(2 10) ${TILT}`}>
        <Path d={TICKET_MAIN} fill={c.primary} />
      </G>
      <G transform="translate(10 22) rotate(18 74 50)">
        <Path d={TICKET_STUB} fill={c.brandSoft} />
        <Path d={PERFORATION} {...line} stroke={c.onPrimary} strokeWidth={2.5} strokeDasharray="3 3.5" />
      </G>
    </>
  ),
};
