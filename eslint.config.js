import js from '@eslint/js';
import globals from 'globals';
import ts from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

/**
 * Root ESLint config for the plain-TypeScript workspace packages
 * (`packages/shared`, `apps/agent`). The SvelteKit app (`apps/web`) lints
 * itself with its own Svelte-aware config.
 */
export default ts.config(
	{
		ignores: ['**/node_modules/**', '**/dist/**', 'apps/web/**', '**/*.tsbuildinfo']
	},
	js.configs.recommended,
	...ts.configs.recommended,
	prettier,
	{
		files: ['packages/**/*.ts', 'apps/agent/**/*.ts'],
		languageOptions: {
			globals: { ...globals.node }
		}
	}
);
