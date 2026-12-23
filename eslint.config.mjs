import js from "@eslint/js";
import nextPlugin from "@next/eslint-plugin-next";
import globals from "globals";
import tseslint from "typescript-eslint";

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "data/erm/**",
      "data/brm/**",
      "data/test-artifacts/**",
      "node_modules/**",
      "restore-points/**",
      "backups/**",
      "prisma/seed.ts",
      "next-env.d.ts"
    ]
  },
  js.configs.recommended,
  { files: ["scripts/erm/course.js"], languageOptions: { globals: globals.browser } },
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: {
      "@next/next": nextPlugin
    },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules
    }
  },
  {
    files: ["scripts/**/*.mjs", "*.cjs"],
    languageOptions: {
      globals: globals.node
    }
  },
  {
    files: ["tests/**/*.mjs"],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser
      }
    }
  }
];

export default eslintConfig;
