/** Merge parsed résumé, GitHub, and LinkedIn material into one context block. */
export interface ProfileParts {
	resumeText?: string | null;
	githubText?: string | null;
	linkedinUrl?: string | null;
}

/** Build the combined, LLM/Moss-ready profile text from available parts. */
export function buildProfileText(parts: ProfileParts): string {
	const sections: string[] = [];
	if (parts.resumeText?.trim()) sections.push(`# Résumé\n${parts.resumeText.trim()}`);
	if (parts.githubText?.trim()) sections.push(`# GitHub\n${parts.githubText.trim()}`);
	if (parts.linkedinUrl?.trim()) sections.push(`# LinkedIn\n${parts.linkedinUrl.trim()}`);
	return sections.join('\n\n');
}
