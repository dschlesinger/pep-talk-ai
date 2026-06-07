import { describe, it, expect } from 'vitest';
import { parseGithubUsername } from './github';

describe('parseGithubUsername', () => {
	it('extracts the handle from a profile URL', () => {
		expect(parseGithubUsername('https://github.com/dschlesinger')).toBe('dschlesinger');
	});

	it('extracts the owner from a deeper URL', () => {
		expect(parseGithubUsername('https://github.com/foo/bar')).toBe('foo');
	});

	it('accepts a bare username', () => {
		expect(parseGithubUsername('octocat')).toBe('octocat');
	});

	it('returns null for empty or invalid input', () => {
		expect(parseGithubUsername('')).toBeNull();
		expect(parseGithubUsername('not a real handle!')).toBeNull();
	});
});
