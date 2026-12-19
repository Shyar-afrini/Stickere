// Two kinds of tests:
// - "app": unit and edge-case tests of the app's logic, in the React Native test environment (jest-expo).
// - "server": integration tests of the API routes, in Node, with real ffmpeg and an in-memory Postgres (PGlite).
const moduleNameMapper = { "^@/(.*)$": "<rootDir>/src/$1" };

module.exports = {
  projects: [
    {
      displayName: "app",
      preset: "jest-expo",
      moduleNameMapper: { ...moduleNameMapper, "^lucide-react-native$": "<rootDir>/jest/lucide-react-native.js" },
      testMatch: ["<rootDir>/src/**/__tests__/**/*.test.ts?(x)"],
    },
    {
      displayName: "server",
      preset: "jest-expo/node",
      moduleNameMapper,
      testMatch: ["<rootDir>/server/__tests__/**/*.test.ts"],
      // ffmpeg and PGlite start slower than a unit test.
      testTimeout: 30_000,
    },
  ],
};
