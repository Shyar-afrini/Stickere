// Unit and edge-case tests of the app's logic, in the React Native test environment (jest-expo).
// The API's tests are in apps/backend, the shared rules' in packages/shared.
module.exports = {
  displayName: "mobile",
  preset: "jest-expo",
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "^lucide-react-native$": "<rootDir>/jest/lucide-react-native.js",
  },
  testMatch: ["<rootDir>/src/**/__tests__/**/*.test.ts?(x)"],
};
