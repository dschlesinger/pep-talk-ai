import { describe, it, expect } from 'vitest';
import { chunkProfile, userIndexName } from './moss';

describe('userIndexName', () => {
	it('namespaces the index per user', () => {
		expect(userIndexName('abc-123')).toBe('user-knowledge-abc-123');
	});
});

describe('chunkProfile', () => {
	it('splits into one document per top-level heading', () => {
		const docs = chunkProfile('# Résumé\nfoo\n# GitHub\nbar');
		expect(docs).toHaveLength(2);
		expect(docs[0]).toEqual({ id: 'section-0', text: '# Résumé\nfoo' });
		expect(docs[1]?.text).toContain('# GitHub');
	});

	it('falls back to a single document when there are no headings', () => {
		const docs = chunkProfile('just some text');
		expect(docs).toEqual([{ id: 'section-0', text: 'just some text' }]);
	});
});
