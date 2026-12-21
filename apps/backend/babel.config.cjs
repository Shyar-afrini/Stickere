// Only for Jest: turns the TypeScript sources and tests into CommonJS so `jest.mock` works. The server itself is
// built by tsup (esbuild).
module.exports = {
  presets: [["@babel/preset-typescript", { onlyRemoveTypeImports: true }]],
  plugins: ["@babel/plugin-transform-modules-commonjs"],
};
