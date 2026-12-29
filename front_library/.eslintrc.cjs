module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  extends: [
    'eslint:recommended',
    'plugin:react/recommended',
    'plugin:react/jsx-runtime',
    'plugin:react-hooks/recommended',
  ],
  ignorePatterns: ['dist', '.eslintrc.cjs'],
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  settings: { react: { version: '18.2' } },
  plugins: ['react-refresh'],
  rules: {
    'react/jsx-no-target-blank': 'off',
    // Plain JS project without PropTypes; copy uses real apostrophes.
    'react/prop-types': 'off',
    'react/no-unescaped-entities': 'off',
    'react-refresh/only-export-components': [
      'warn',
      { allowConstantExport: true },
    ],
    // Native controls live only in the ui/ primitives (Button, IconButton,
    // Pressable, TextField, Select, ChoiceGroup, Switch, Checkbox); the rest
    // of the app composes those so every control looks and behaves the same.
    'no-restricted-syntax': [
      'error',
      {
        selector: 'JSXOpeningElement[name.name=/^(button|input|select|textarea|option|label)$/]',
        message: 'Use a component from src/components/ui (Button, Pressable, TextField, Select, ChoiceGroup, Switch, Checkbox) instead of a native control.',
      },
    ],
  },
  overrides: [
    { files: ['src/components/ui/**'], rules: { 'no-restricted-syntax': 'off' } },
  ],
}
