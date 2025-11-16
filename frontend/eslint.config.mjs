import { FlatCompat } from '@eslint/eslintrc';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    rules: {
      // Convert 'any' errors to warnings (will fix later)
      '@typescript-eslint/no-explicit-any': 'warn',
      // Convert unescaped entities errors to warnings
      'react/no-unescaped-entities': 'warn',
      // Allow unused variables prefixed with underscore (intentional)
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
      // Ensure react-hooks rules are available
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
];

export default eslintConfig;
