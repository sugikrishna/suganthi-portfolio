import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // R3F: per-frame code mutates three.js objects (uniforms, vectors, materials) in place inside
  // useFrame by design, to avoid allocating every frame. The React Compiler immutability rule
  // treats those objects as React state, so it is turned off for the canvas layer only.
  {
    files: ["components/canvas/**/*.tsx", "components/three/**/*.tsx"],
    rules: { "react-hooks/immutability": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Vendored decoders copied from three/examples.
    "public/draco/**",
  ]),
]);

export default eslintConfig;
