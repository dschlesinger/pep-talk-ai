import { describe, it, expect } from 'vitest';
import { buildProfileText } from './profile';

describe('buildProfileText', () => {
	it('combines all provided sections with headers', () => {
		const text = buildProfileText({
			resumeText: 'résumé body',
			githubText: 'github body',
			linkedinUrl: 'https://linkedin.com/in/x'
		});
		expect(text).toContain('# Résumé\nrésumé body');
		expect(text).toContain('# GitHub\ngithub body');
		expect(text).toContain('# LinkedIn\nhttps://linkedin.com/in/x');
	});

	it('includes only the parts that have content', () => {
		expect(buildProfileText({ resumeText: 'only resume' })).toBe('# Résumé\nonly resume');
	});

	it('treats whitespace-only and missing parts as empty', () => {
		expect(buildProfileText({ githubText: '   ', linkedinUrl: null })).toBe('');
		expect(buildProfileText({})).toBe('');
	});
});
