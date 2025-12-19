import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["main.tsx"],
  format: ["cjs", "esm"],
  dts: true,
  clean: true,
  external: ["react"],
});
