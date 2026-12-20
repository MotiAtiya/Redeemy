import type { TextStyle } from 'react-native';

/** react-native-web supports 'start', but React Native's types do not list it. */
export const textStart = { textAlign: 'start' } as unknown as TextStyle;
