import type { TextStyle } from 'react-native';

/** react-native-web supports 'start', but React Native's types do not list it. */
export const textStart = { textAlign: 'start' } as unknown as TextStyle;

/** Lets a name take its own direction: "Disney+" in a Hebrew line, not "+Disney". */
export const isolate = (text: string) => `\u2068${text}\u2069`;
