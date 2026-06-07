/**
 * Fetch a public GitHub profile + top repositories and render them as plain
 * text for the hype agent's knowledge index. Best-effort: returns null on any
 * failure so a bad/missing URL never blocks profile saving.
 */

/** Extract a GitHub username from a profile URL or raw handle. */
export function parseGithubUsername(input: string): string | null {
	const trimmed = input.trim();
	if (!trimmed) return null;
	const urlMatch = trimmed.match(/github\.com\/([A-Za-z0-9-]+)/i);
	if (urlMatch) return urlMatch[1] ?? null;
	// Allow a bare username.
	if (/^[A-Za-z0-9-]+$/.test(trimmed)) return trimmed;
	return null;
}

interface GithubRepo {
	name: string;
	description: string | null;
	language: string | null;
	stargazers_count: number;
	fork: boolean;
}

export interface GithubSummary {
	text: string;
	json: Record<string, unknown>;
}

/**
 * Build a text + structured summary of a user's public GitHub presence.
 * Pass an optional token to lift the unauthenticated rate limit (60 → 5000/hr).
 */
export async function fetchGithubSummary(
	githubUrl: string,
	token?: string
): Promise<GithubSummary | null> {
	const username = parseGithubUsername(githubUrl);
	if (!username) return null;

	const headers: Record<string, string> = {
		Accept: 'application/vnd.github+json',
		'User-Agent': 'pep-talk-ai'
	};
	if (token) headers.Authorization = `Bearer ${token}`;
	try {
		const [userRes, reposRes] = await Promise.all([
			fetch(`https://api.github.com/users/${username}`, { headers }),
			fetch(`https://api.github.com/users/${username}/repos?sort=pushed&per_page=10`, { headers })
		]);
		if (!userRes.ok) return null;

		const user = (await userRes.json()) as Record<string, unknown>;
		const repos = (reposRes.ok ? ((await reposRes.json()) as GithubRepo[]) : []).filter(
			(r) => !r.fork
		);

		const lines = [
			`GitHub profile: ${user.name ?? username} (@${username})`,
			user.bio ? `Bio: ${user.bio}` : null,
			typeof user.public_repos === 'number' ? `Public repos: ${user.public_repos}` : null,
			typeof user.followers === 'number' ? `Followers: ${user.followers}` : null,
			repos.length ? 'Notable repositories:' : null,
			...repos.slice(0, 8).map((r) => {
				const meta = [r.language, r.stargazers_count ? `${r.stargazers_count}★` : null]
					.filter(Boolean)
					.join(', ');
				return `- ${r.name}${meta ? ` (${meta})` : ''}${r.description ? `: ${r.description}` : ''}`;
			})
		].filter(Boolean);

		return {
			text: lines.join('\n'),
			json: { username, name: user.name, bio: user.bio, repos: repos.slice(0, 8) }
		};
	} catch {
		return null;
	}
}
