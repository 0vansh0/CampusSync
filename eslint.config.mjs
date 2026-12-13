import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**'] },
  {
    files: ['apps/*/src/**/*.{ts,tsx}', 'apps/api/prisma/*.ts', 'tests/*.ts', 'packages/**/*.ts'],
    extends: [tseslint.configs.recommended],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
    },
  },
  {
    files: [
      'apps/web/src/features/immersion/admin.tsx',
      'apps/web/src/features/dashboard.tsx',
      'apps/web/src/features/immersion/portals.tsx',
      'apps/web/src/features/immersion/student-accommodation.tsx',
      'apps/web/src/features/auth/landing.tsx',
    ],
    rules: { 'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }] },
  },
)
