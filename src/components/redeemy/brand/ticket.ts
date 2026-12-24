/**
 * The logo's drawing on a 100×100 grid, the same as scripts/build-icons.mjs:
 * a ticket with side notches, a perforation line and a ✓, tilted 10°.
 */
export const TICKET = 'M24 30H76A6 6 0 0 1 82 36V43A7 7 0 0 0 82 57V64A6 6 0 0 1 76 70H24A6 6 0 0 1 18 64V57A7 7 0 0 0 18 43V36A6 6 0 0 1 24 30Z';
/** The part left of the perforation, and the stub that tears off. */
export const TICKET_MAIN = 'M24 30H66V70H24A6 6 0 0 1 18 64V57A7 7 0 0 0 18 43V36A6 6 0 0 1 24 30Z';
export const TICKET_STUB = 'M66 30H76A6 6 0 0 1 82 36V43A7 7 0 0 0 82 57V64A6 6 0 0 1 76 70H66Z';
export const PERFORATION = 'M66 35.5V64.5';
export const CHECK = 'M32 50.5L39.5 58L53 44.5';
/** Length of CHECK, for drawing it with a dash offset. */
export const CHECK_LENGTH = 30;
export const TILT = 'rotate(-10 50 50)';

/** The five dashes of the perforation (dasharray 3 3.5 from y 35.5), one path each. */
export const PERFORATION_DASHES = [0, 1, 2, 3, 4].map((i) => `M66 ${35.5 + 6.5 * i}V${38.5 + 6.5 * i}`);
