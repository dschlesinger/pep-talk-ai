import { describe, it, expect } from 'vitest';
import { groupTurns, type TranscriptTurnView } from './transcript';

const turn = (
	id: string,
	role: 'user' | 'agent',
	text: string,
	final = true
): TranscriptTurnView => ({ id, role, text, final });

describe('groupTurns', () => {
	it('returns an empty array for no turns', () => {
		expect(groupTurns([])).toEqual([]);
	});

	it('keeps a single turn as-is (trimmed)', () => {
		expect(groupTurns([turn('a', 'agent', '  Hey there!  ')])).toEqual([
			{ id: 'a', role: 'agent', text: 'Hey there!', final: true }
		]);
	});

	it('merges consecutive same-speaker segments into one bubble', () => {
		const grouped = groupTurns([
			turn('a', 'user', 'I just'),
			turn('b', 'user', 'landed my dream job')
		]);
		expect(grouped).toHaveLength(1);
		expect(grouped[0]).toMatchObject({ id: 'a', role: 'user', text: 'I just landed my dream job' });
	});

	it('starts a new bubble when the speaker changes', () => {
		const grouped = groupTurns([
			turn('a', 'agent', 'How are you?'),
			turn('b', 'user', 'Pretty good'),
			turn('c', 'agent', 'Love that')
		]);
		expect(grouped.map((t) => t.role)).toEqual(['agent', 'user', 'agent']);
		expect(grouped.map((t) => t.text)).toEqual(['How are you?', 'Pretty good', 'Love that']);
	});

	it('drops an exact adjacent repeat (echoed duplicate) within a bubble', () => {
		const grouped = groupTurns([
			turn('a', 'agent', 'Hey there, on a scale of one to ten?'),
			turn('b', 'agent', 'Hey there, on a scale of one to ten?')
		]);
		expect(grouped).toHaveLength(1);
		expect(grouped[0].text).toBe('Hey there, on a scale of one to ten?');
	});

	it('drops a continuation that is already a suffix of the bubble', () => {
		const grouped = groupTurns([
			turn('a', 'agent', 'You crushed it talking about your projects'),
			turn('b', 'agent', 'your projects')
		]);
		expect(grouped).toHaveLength(1);
		expect(grouped[0].text).toBe('You crushed it talking about your projects');
	});

	it("tracks the latest segment's final flag for the bubble", () => {
		const grouped = groupTurns([
			turn('a', 'agent', 'Thinking', false),
			turn('b', 'agent', 'out loud', true)
		]);
		expect(grouped).toHaveLength(1);
		expect(grouped[0].final).toBe(true);
	});

	it('skips empty/whitespace-only continuations', () => {
		const grouped = groupTurns([turn('a', 'user', 'Yeah'), turn('b', 'user', '   ')]);
		expect(grouped).toHaveLength(1);
		expect(grouped[0].text).toBe('Yeah');
	});
});
