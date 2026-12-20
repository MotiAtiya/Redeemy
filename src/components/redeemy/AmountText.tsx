import { Text, type StyleProp, type TextStyle } from 'react-native';

interface Props {
  /** An already formatted amount, e.g. "₪1,234.50". */
  amount: string;
  style?: StyleProp<TextStyle>;
  centsStyle: StyleProp<TextStyle>;
}

/** A price with smaller agorot. */
export function AmountText({ amount, style, centsStyle }: Props) {
  const point = amount.lastIndexOf('.');
  return (
    <Text style={style} numberOfLines={1}>
      {point < 0 ? amount : amount.slice(0, point)}
      {point >= 0 && <Text style={centsStyle}>{amount.slice(point)}</Text>}
    </Text>
  );
}
