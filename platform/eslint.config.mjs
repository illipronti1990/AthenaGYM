// Fast lint tier. Everything here runs without type information, which is
// what keeps it quick enough for a pre-commit hook. The rules that need the
// type checker live in eslint.typed.config.mjs and run on their own script.
import js from "@eslint/js";
import nextPlugin from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import { createTypeScriptImportResolver } from "eslint-import-resolver-typescript";
import importX from "eslint-plugin-import-x";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

import quality from "./eslint-rules/index.cjs";

export default defineConfig([
  {
    linterOptions: {
      reportUnusedDisableDirectives: "error",
    },
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      // Nest @Module() classes are empty by design — option C, not a cleanup.
      "@typescript-eslint/no-extraneous-class": "error",
      // Non-mechanical: left as warn for a later human pass (not option C).
      "@typescript-eslint/no-non-null-assertion": "warn",
      "@typescript-eslint/no-require-imports": "error",
      "@typescript-eslint/no-dynamic-delete": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "no-useless-escape": "error",
    },
  },

  {
    plugins: { "import-x": importX, "import-x-debt": importX },
    settings: {
      "import-x/resolver-next": [
        createTypeScriptImportResolver({
          noWarnOnMultipleProjects: true,
          project: [
            "apps/web/tsconfig.json",
            "apps/api/tsconfig.json",
            "packages/*/tsconfig.json",
          ],
        }),
      ],
    },
    rules: {
      "import-x/no-unresolved": "error",
      "import-x/no-duplicates": "error",
      "import-x/no-restricted-paths": [
        "error",
        {
          zones: [
            {
              target: [
                "./apps/web/src/app/**/*",
                "./apps/web/src/modules/**/*",
                "./apps/web/src/components/**/*",
                "./packages/ui/src/**/*",
              ],
              from: "./apps/api/src/**/*",
            },
          ],
        },
      ],
      "import-x-debt/no-restricted-paths": [
        "warn",
        {
          zones: [
            {
              target: [
                "./apps/web/src/app/**/*",
                "./apps/web/src/modules/**/*",
                "./apps/web/src/components/**/*",
              ],
              from: "./apps/web/src/lib/supabase/**/*",
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "apps/**/*.{js,jsx,ts,tsx,mjs,cjs}",
      "packages/**/*.{js,jsx,ts,tsx,mjs,cjs}",
    ],
    plugins: { quality },
    rules: {
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-var": "error",
      "prefer-const": "error",
      // OPTION C (2026-09-04) — config re-scope, not a cleanup.
      // These budgets were installed against Nest services and React panels
      // that were not written for them (55 files over 350 lines, 155
      // complexity hits). Re-enable incrementally via the file-size
      // refactor prompt. Do not treat this commit as cleaner code.
      complexity: "off",
      "max-depth": "off",
      "max-statements": "off",
      "max-params": "off",
      "max-lines-per-function": "off",
      "max-nested-callbacks": "off",
      "quality/max-lines": "off",
      "quality/no-direct-console": [
        "error",
        { logger: "getPino() / Nest Logger / the project logging helper" },
      ],
      "quality/no-direct-data-access": [
        "error",
        {
          modules: [
            "@/lib/supabase/server",
            "@/lib/supabase/client",
            "@supabase/ssr",
            "@supabase/supabase-js",
          ],
          bindings: [
            "createClient",
            "createServerClient",
            "createBrowserClient",
          ],
          layers: [
            "/apps/web/src/app/",
            "/apps/web/src/modules/",
            "/apps/web/src/components/",
            "/packages/ui/",
          ],
          extensions: [".tsx"],
        },
      ],
    },
  },
  {
    // Process entrypoints and the browser RUM helper — console is the sink.
    // Option C: scoped out, not rewritten to Pino.
    files: [
      "apps/api/src/observability/observability.core.ts",
      "apps/api/src/observability/otel.ts",
      "apps/api/src/main.ts",
      "apps/api/src/vercel.ts",
      "apps/worker/src/main.ts",
      "apps/ai-service/src/main.js",
      "apps/analytics-service/src/main.js",
      "packages/ui/src/monitoring/reportError.ts",
    ],
    rules: {
      "quality/no-direct-console": "off",
    },
  },
  {
    // Nest empty @Module() classes — option C, not dummy members.
    files: ["**/*.module.ts"],
    rules: {
      "@typescript-eslint/no-extraneous-class": "off",
    },
  },
  {
    // Cookie session BFF — these routes are the adapter. The rule's layer
    // list includes all of src/app/. Option C: scoped out, not extracted.
    files: [
      "apps/web/src/app/api/auth/login/route.ts",
      "apps/web/src/app/api/auth/logout/route.ts",
      "apps/web/src/app/api/auth/session/route.ts",
    ],
    rules: {
      "quality/no-direct-data-access": "off",
    },
  },
  {
    // CJS sidecar stubs — option C.
    files: ["apps/ai-service/**", "apps/analytics-service/**"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  {
    // Rule IDs only — not next/core-web-vitals. Existing eslint-disable
    // comments in the web app reference these names; without the plugins
    // ESLint reports "Definition for rule was not found" as an error.
    files: [
      "apps/web/**/*.{js,jsx,ts,tsx}",
      "packages/ui/**/*.{js,jsx,ts,tsx}",
    ],
    plugins: { "react-hooks": reactHooks, "@next/next": nextPlugin },
    rules: {
      // Curated subset, not next/core-web-vitals. Warn so existing
      // eslint-disable comments stay valid and the gate is not born red.
      "react-hooks/exhaustive-deps": "warn", // baseline 67 (rule-not-found before plugin)
      "@next/next/no-img-element": "warn", // baseline 22 (rule-not-found before plugin)
    },
  },
  {
    files: [
      "**/*.test.{ts,tsx}",
      "**/{__tests__,__mocks__,fixtures,mocks}/**/*.{ts,tsx}",
    ],
    plugins: { quality },
    rules: {
      // Option C: size budgets off everywhere, including tests.
      "quality/max-lines": "off",
    },
  },
  {
    files: ["**/*.test.{ts,tsx}", "**/*.spec.ts"],
    rules: {
      "max-statements": "off",
      "max-lines-per-function": "off",
      "max-nested-callbacks": "off",
      "import-x/no-restricted-paths": "off",
      "import-x-debt/no-restricted-paths": "off",
    },
  },
  {
    files: ["eslint-rules/**/*.cjs"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { module: "readonly", require: "readonly" },
    },
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  globalIgnores([
    ".claude/**",
    ".cursor/**",
    ".agents/**",
    ".github/agents/**",
    ".github/hooks/**",
    ".github/skills/**",
    "node_modules/**",
    "**/node_modules/**",
    "dist/**",
    "**/dist/**",
    "build/**",
    ".next/**",
    "**/.next/**",
    "**/next-env.d.ts",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "**/*.tsbuildinfo",
    "package-lock.json",
    "pnpm-lock.yaml",
    "scripts/**",
    "apps/web/scripts/**",
    "apps/api/scripts/**",
    "supabase/**",
    ".deploy-api/**",
    ".deploy-api-flat/**",
    "api/**",
    "tests/load/**",
    "public/**",
    "apps/web/public/**",
  ]),
]);
