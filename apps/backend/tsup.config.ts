import { defineConfig } from "tsup";

// One ES module for Node (`dist/index.js`). npm packages stay in node_modules; the workspace's own TypeScript
// (`@stickere/shared`) is bundled in, since Node can't run it from there.
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  platform: "node",
  target: "node22",
  sourcemap: true,
  clean: true,
  noExternal: [/^@stickere\//],
});
