import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'

const readonly = (names) => Object.fromEntries(names.map((n) => [n, 'readonly']))

const shared = readonly(['console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'URL', 'URLSearchParams', 'TextEncoder', 'TextDecoder', 'structuredClone', 'AbortController'])
const browser = readonly(['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'fetch', 'Blob', 'File', 'FormData', 'CustomEvent', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'HTMLElement', 'CSS', 'matchMedia', 'getComputedStyle'])
const node = readonly(['process', 'Buffer', 'fetch'])

export default [
  { ignores: ['dist/**', 'node_modules/**', 'playwright-report/**', 'test-results/**', 'simulator/.venv/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...shared, ...browser },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // React diimpor eksplisit di seluruh proyek; awalan _ menandai nilai yang sengaja diabaikan.
      'no-unused-vars': ['error', { varsIgnorePattern: '^(React$|_)', argsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
  {
    files: ['server/**/*.js', 'api/**/*.js', 'scripts/**/*.mjs', 'db/**/*.mjs', 'tests/**/*.{js,mjs}', 'e2e/**/*.js', '*.config.{js,cjs,mjs}'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...shared, ...node, module: 'writable' } },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
]
