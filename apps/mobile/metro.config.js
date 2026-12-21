const { getDefaultConfig } = require("expo/metro-config");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

config.resolver.sourceExts.push("sql");
// expo-sqlite's web build (`expo start --web`) loads SQLite as WebAssembly.
config.resolver.assetExts.push("wasm");

module.exports = config;
