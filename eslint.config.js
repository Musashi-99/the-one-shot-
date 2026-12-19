// Type errors and unused code are caught by `tsc`; ESLint covers hook rules and common mistakes.
import babel from '@babel/eslint-parser'
import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'

const typescript = (files, plugins) => ({
  files,
  languageOptions: {
    parser: babel,
    parserOptions: { requireConfigFile: false, babelOptions: { babelrc: false, configFile: false, parserOpts: { plugins } } },
  },
  plugins: { 'react-hooks': hooks },
  rules: {
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'warn',
    'no-undef': 'off',
    'no-unused-vars': 'off',
  },
})

export default [
  { ignores: ['dist', 'node_modules', 'test-results', 'playwright-report', 'src/sw.template.js'] },
  js.configs.recommended,
  typescript(['**/*.ts'], ['typescript']),
  typescript(['**/*.tsx'], ['typescript', 'jsx']),
]
