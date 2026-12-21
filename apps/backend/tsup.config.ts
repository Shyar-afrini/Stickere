import { defineConfig } from "tsup";

// One ES module for Node (`dist/index.js`, from `src/main.ts`). SWC compiles the Nest decorators (tsup switches to it
// because tsconfig has `emitDecoratorMetadata`). npm packages stay in node_modules; the workspace's own TypeScript
// (`@stickere/shared`) is bundled in, since Node can't run it from there.
export default defineConfig({
  entry: { index: "src/main.ts" },
  format: ["esm"],
  platform: "node",
  target: "node22",
  sourcemap: true,
  clean: true,
  noExternal: [/^@stickere\//],
});
