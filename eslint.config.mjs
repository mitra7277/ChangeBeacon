import tseslint from 'typescript-eslint'
export default tseslint.config(
  { ignores: ['dist/**', 'release/**', 'test-results/**'] },
  { files: ['src/**/*.{ts,tsx}', 'tests/**/*.ts'], extends: tseslint.configs.recommended, rules: { '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }] } }
)
