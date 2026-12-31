import type { TextStyle } from 'react-native';

/**
 * Aligns wrapping text to the reading start: right in Hebrew, left in English.
 *
 * Native treats textAlign logically, so 'left' already means "start" there
 * (CLAUDE.md, RTL rule 6). Browsers treat it physically — see textStart.web.ts.
 * Do not use inside a `direction: 'ltr'` container.
 */
export const textStart: TextStyle = { textAlign: 'left' };

/** Lets a name take its own direction: "Disney+" in a Hebrew line, not "+Disney". */
export const isolate = (text: string) => `\u2068${text}\u2069`;
