import { fixupPluginRules } from "@eslint/compat";
import eslint from "@eslint/js";
import { defineConfig, includeIgnoreFile } from "eslint/config";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import eslintPluginAstro from "eslint-plugin-astro";
import pluginReact from "eslint-plugin-react";
import eslintPluginReactHooks from "eslint-plugin-react-hooks";
import path from "node:path";
import tseslint from "typescript-eslint";

// eslint-plugin-react still uses context APIs removed in ESLint 10; wrap it until it ships native support.
const reactPlugin = fixupPluginRules(pluginReact);

const gitignorePath = path.resolve(import.meta.dirname, ".gitignore");

const baseConfig = defineConfig({
  extends: [eslint.configs.recommended, tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
  languageOptions: {
    parserOptions: {
      projectService: true,
      tsconfigRootDir: import.meta.dirname,
    },
  },
  rules: {
    "no-console": "warn",
    "no-unused-vars": "off",
    "@typescript-eslint/no-unused-vars": [
      "error",
      {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
        destructuredArrayIgnorePattern: "^_",
        ignoreRestSiblings: true,
      },
    ],
    "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
    "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
  },
});

const reactConfig = defineConfig({
  files: ["**/*.{js,jsx,ts,tsx}"],
  extends: [eslintPluginReactHooks.configs.flat["recommended-latest"]],
  plugins: { react: reactPlugin },
  languageOptions: {
    ...pluginReact.configs.flat.recommended.languageOptions,
    globals: {
      window: true,
      document: true,
    },
  },
  settings: { react: { version: "detect" } },
  rules: {
    ...pluginReact.configs.flat.recommended.rules,
    "react/react-in-jsx-scope": "off",
  },
});

const astroConfig = defineConfig({
  files: ["**/*.astro"],
  languageOptions: {
    // astro-eslint-parser does not support projectService yet and warns on every file; hand it a project path instead.
    parserOptions: { projectService: false, project: "./tsconfig.json", tsconfigRootDir: import.meta.dirname },
  },
  rules: {
    "astro/no-set-html-directive": "error",
    "astro/no-unused-css-selector": "warn",
    "astro/prefer-class-list-directive": "warn",
  },
});

// Colors come from the role tokens in src/styles/global.css, so one change restyles every view.
const colorUtilities =
  "(bg|text|border(-[xytrblse])?|divide(-[xy])?|(inset-)?ring(-offset)?|outline|from|via|to|fill|stroke|((inset|drop|text)-)?shadow|placeholder|accent|caret|decoration)";
const palette =
  "(slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)";
const hardcodedStyles = [
  String.raw`(^|[\s:])!?${colorUtilities}-(${palette}\b|\[[a-z]+\])`,
  String.raw`\bbg-cosmic\b`,
  String.raw`#[0-9a-fA-F]{3,8}\b`,
  String.raw`\b(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(`,
  String.raw`-\[[0-9.]+(px|rem|em)\]`,
].join("|");
const hardcodedStylesMessage =
  "Use role tokens (bg-card, text-muted-foreground, bg-primary) and the spacing scale instead of hardcoded values. See context/foundation/design.md.";

const designConfig = defineConfig({
  files: ["src/**/*.{astro,tsx}"],
  // Views still in the old style. S-02 and S-07 remove their entries when they restyle them; do not add new ones.
  ignores: [
    "src/components/Welcome.astro",
    "src/components/auth/**",
    "src/pages/auth/**",
    "src/pages/tournaments/\\[id\\].astro",
  ],
  rules: {
    "no-restricted-syntax": [
      "error",
      // Links are skipped: an anchor like "#add" looks like a hex color.
      {
        selector: `:not(JSXAttribute[name.name="href"]) > Literal[value=/${hardcodedStyles}/]`,
        message: hardcodedStylesMessage,
      },
      { selector: `TemplateElement[value.raw=/${hardcodedStyles}/]`, message: hardcodedStylesMessage },
    ],
  },
});

const scriptsConfig = defineConfig({
  files: ["scripts/**/*.mjs"],
  extends: [tseslint.configs.disableTypeChecked],
  languageOptions: {
    globals: { console: true, process: true, fetch: true, URL: true, URLSearchParams: true, crypto: true },
  },
  rules: { "no-console": "off" },
});

export default defineConfig(
  includeIgnoreFile(gitignorePath),
  // Course tooling (skills and helper scripts) is not part of the app and is not in tsconfig.json.
  { ignores: [".agents/**", ".claude/**"] },
  baseConfig,
  reactConfig,
  eslintPluginAstro.configs["flat/recommended"],
  eslintPluginAstro.configs["flat/jsx-a11y-recommended"],
  astroConfig,
  designConfig,
  scriptsConfig,
  eslintPluginPrettier,
);
