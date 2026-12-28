import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
    { ignores: ['dist/**', '.pglite/**'] },
    {
        files: ['**/*.{js,mjs,ts,tsx}'],
        extends: [js.configs.recommended, tseslint.configs.recommended],
    },
    {
        files: ['**/*.{js,mjs}'],
        languageOptions: { globals: { process: 'readonly' } },
    },
);
