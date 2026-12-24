import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@/features/*/*"], message: "Import a feature through its index.ts." },
            { group: ["@refinedev/*"], message: "Refine has been removed." },
          ],
        },
      ],
    },
  },
  {
    // The router loads pages directly, so each page's code is fetched only when opened.
    files: ["src/app/router/router.tsx"],
    rules: { "no-restricted-imports": "off" },
  },
  {
    // Layers point inwards: shared code must not know about features.
    files: ["src/shared/**", "src/config/**", "src/store/**"],
    rules: { "no-restricted-imports": ["error", { patterns: ["@/features/*", "@/app/*"] }] },
  },
  {
    // The transport and service layers stay free of React.
    files: ["src/features/*/api/**", "src/features/*/service/**"],
    rules: { "no-restricted-imports": ["error", { patterns: ["react", "@tanstack/react-query", "@/features/*/*"] }] },
  },
);
