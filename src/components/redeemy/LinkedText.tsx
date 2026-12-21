import { Text } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';
import { splitLinks } from '@/lib/links';
import { openLink } from '@/lib/openLink';

/** Text whose web addresses can be pressed. Goes inside a Text, which gives it its style. */
export function LinkedText({ text }: { text: string }) {
  const colors = useAppTheme();
  return (
    <>
      {splitLinks(text).map(({ text: part, url }, index) =>
        url ? (
          <Text
            key={index}
            style={{ color: colors.primary, textDecorationLine: 'underline' }}
            accessibilityRole="link"
            onPress={() => void openLink(url)}
          >
            {/* Kept left to right inside Hebrew, or a final "/" jumps to the other side */}
            {`\u2066${part}\u2069`}
          </Text>
        ) : (
          part
        ),
      )}
    </>
  );
}
