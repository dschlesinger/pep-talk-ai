/** Transcript grouping for the live session view. */

/** A single rendered transcript turn (one chat bubble). */
export type TranscriptTurnView = {
	id: string;
	role: 'user' | 'agent';
	text: string;
	final: boolean;
};

/**
 * Collapse consecutive segments from the same speaker into one bubble.
 *
 * LiveKit delivers a fresh transcription segment id per spoken sentence, so a
 * single utterance would otherwise fragment into several bubbles. Adjacent text
 * that exactly repeats (or is already a suffix of) the current bubble — e.g. an
 * echoed greeting — is dropped rather than concatenated.
 */
export function groupTurns(turns: TranscriptTurnView[]): TranscriptTurnView[] {
	const out: TranscriptTurnView[] = [];
	for (const t of turns) {
		const last = out[out.length - 1];
		const text = t.text.trim();
		if (last && last.role === t.role) {
			if (text && text !== last.text && !last.text.endsWith(text)) {
				last.text = last.text ? `${last.text} ${text}` : text;
			}
			// The bubble's "final" state tracks the most recent segment in it.
			last.final = t.final;
		} else {
			out.push({ ...t, text });
		}
	}
	return out;
}
