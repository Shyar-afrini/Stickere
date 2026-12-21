const path = require("node:path");

module.exports = {
  displayName: "shared",
  testEnvironment: "node",
  testMatch: ["<rootDir>/src/**/__tests__/**/*.test.ts"],
  transform: { "\\.ts$": ["babel-jest", { configFile: path.join(__dirname, "babel.config.cjs") }] },
};
