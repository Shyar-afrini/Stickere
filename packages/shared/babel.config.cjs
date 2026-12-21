// Only for Jest. The app (Metro) and the API (tsup) compile this package's TypeScript themselves.
module.exports = {
  presets: ["@babel/preset-typescript"],
  plugins: ["@babel/plugin-transform-modules-commonjs"],
};
