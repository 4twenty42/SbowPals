// Only catches real mistakes: a name used that is never defined or imported, or an import of a name a sibling module does
// not export. No style rules.
import globals from 'globals';

const rules = { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-import-assign': 'error' };

export default [
  { ignores: ['node_modules/**', 'dist/**'] },
  { files: ['src/web/**/*.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser } }, rules },
  // The zip maker runs in the app, not in the page.
  { files: ['src/web/zip.js'], languageOptions: { globals: { ...globals.node } } },
  { files: ['src/app/**/*.cjs', 'scripts/**/*.cjs'], languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: { ...globals.node } }, rules },
  { files: ['src/app/mac-dock.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: { ObjC: 'readonly', $: 'readonly', Ref: 'readonly' } }, rules },
  // art.mjs also sends code to run inside a page.
  { files: ['scripts/**/*.mjs'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node, ...globals.browser } }, rules },
  { files: ['test/**/*.mjs', 'eslint.config.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node } }, rules },
];
