// Dates are tested in the users' time zone. Run with TZ=America/Los_Angeles (or any
// other) to check the same tests elsewhere.
process.env.TZ ??= 'Asia/Jerusalem';

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|@hebcal/.*|quick-lru)',
  ],
  moduleNameMapper: {
    // ESM-only package: its exports map has no entry Jest can resolve
    '^@hebcal/core$': '<rootDir>/node_modules/@hebcal/core/dist/esm/index.js',
  },
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
  ],
};
