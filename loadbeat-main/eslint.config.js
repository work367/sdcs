import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    // Generated bundles, vendored archives and third-party frontends carry
    // their own toolchains and are intentionally excluded.
    ignores: ['dist/', 'edge/', 'node_modules/', 'apps/', 'public/', 'package-lock.json'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.mjs'],
    rules: {
      'no-undef': 'off',
      // The server deliberately types loosely at provider boundaries; the
      // runtime guards live in pinGate/appHandler instead of the type layer.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
  {
    files: ['src/**/*.tsx', 'src/**/*.ts'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Data loading in effects is the established idiom across this app's
      // views; the compiler-era strictness for setState-in-effect and external
      // mutations (location.hash) is tracked as warnings, not release gates.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
    },
  },
  {
    files: ['server/**/*.ts', 'scripts/**/*.mjs', 'tests/**/*.ts', 'tests/**/*.mjs', '*.ts', '*.mjs'],
    languageOptions: { globals: { ...globals.node } },
  },
  prettier
);
