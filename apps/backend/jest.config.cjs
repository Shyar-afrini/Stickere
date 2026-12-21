// Integration tests of the API routes, in Node, with real ffmpeg and an in-memory Postgres (PGlite).
// `npm test` runs Jest under --experimental-vm-modules because PGlite loads its WebAssembly with a dynamic import.
const path = require("node:path");

module.exports = {
  displayName: "backend",
  testEnvironment: "node",
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
  testMatch: ["<rootDir>/src/**/__tests__/**/*.test.ts"],
  transform: { "\\.ts$": ["babel-jest", { configFile: path.join(__dirname, "babel.config.cjs") }] },
  // ffmpeg and PGlite start slower than a unit test.
  testTimeout: 30_000,
};
