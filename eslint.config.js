// Flat ESLint config for the whole repo.
import compat from 'eslint-plugin-compat';
import tseslint from 'typescript-eslint';

const BROWSER_APPS = ['apps/desktop/src/**/*.{ts,tsx}', 'apps/relay/audience/src/**/*.{ts,tsx}'];

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/target/**',
      '**/gen/**',
      '**/.wrangler/**',
      '**/playwright-report/**',
      '**/test-results/**',
      'apps/desktop/src-tauri/**',
    ],
  },
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-control-regex': 'error',
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  {
    // Target-environment contract (TESTING.md section 5): browserslist comes from each app's package.json.
    files: BROWSER_APPS,
    plugins: { compat },
    rules: { 'compat/compat': 'error' },
  },
];
