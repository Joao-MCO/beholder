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
    {
        files: ['extension/**/*.js'],
        languageOptions: {
            globals: {
                atob: 'readonly',
                btoa: 'readonly',
                chrome: 'readonly',
                crypto: 'readonly',
                document: 'readonly',
                fetch: 'readonly',
                importScripts: 'readonly',
                CSSStyleSheet: 'readonly',
                FontFace: 'readonly',
                URL: 'readonly',
                URLSearchParams: 'readonly',
                Option: 'readonly',
                globalThis: 'readonly',
                location: 'readonly',
                setTimeout: 'readonly',
                clearTimeout: 'readonly',
                window: 'readonly',
                WebSocket: 'readonly',
            },
        },
    },
);
