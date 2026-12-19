const { getDefaultConfig } = require("expo/metro-config");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

config.resolver.sourceExts.push("sql");
// expo-sqlite's web build loads SQLite as WebAssembly; the server export (`expo export --platform web`) bundles it.
config.resolver.assetExts.push("wasm");

module.exports = config;
