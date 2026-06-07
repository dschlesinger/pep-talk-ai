<script lang="ts">
	import { untrack } from 'svelte';

	let { data } = $props();

	// Seed the form once from server data; the fields are user-edited thereafter.
	let linkedinUrl = $state(untrack(() => data.profile?.linkedin_url ?? ''));
	let githubUrl = $state(untrack(() => data.profile?.github_url ?? ''));
	let resumeFile = $state<FileList | null>(null);
	let saving = $state(false);
	let result = $state<{ ok: boolean; message: string; warnings: string[] } | null>(null);

	const hasContext = $derived(Boolean(data.profile?.profile_text));
	// Storage path looks like "<userId>/<timestamp>-<filename>"; show the filename.
	const savedResumeName = $derived(
		data.profile?.resume_path?.split('/').pop()?.replace(/^\d+-/, '') ?? null
	);

	async function save(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		result = null;
		const fd = new FormData();
		fd.set('linkedin_url', linkedinUrl);
		fd.set('github_url', githubUrl);
		if (resumeFile?.[0]) fd.set('resume', resumeFile[0]);

		try {
			const res = await fetch('/api/profile', { method: 'POST', body: fd });
			const body = (await res.json().catch(() => ({}))) as {
				message?: string;
				warnings?: string[];
			};
			if (!res.ok) throw new Error(body.message ?? `Save failed (${res.status})`);
			result = {
				ok: true,
				message: 'Saved. Pep will use this in your next session.',
				warnings: body.warnings ?? []
			};
		} catch (err) {
			result = {
				ok: false,
				message: err instanceof Error ? err.message : String(err),
				warnings: []
			};
		} finally {
			saving = false;
		}
	}
</script>

<section class="rise mx-auto max-w-xl">
	<p class="label mb-3">Step 01 — your material</p>
	<h1 class="mb-2 text-4xl font-bold tracking-tight">Profile</h1>
	<p class="mb-10 text-ink-soft">
		The more Pep knows, the more specific — and believable — the hype.
	</p>

	<form class="flex flex-col gap-6" onsubmit={save}>
		<label class="flex flex-col gap-2">
			<span class="label">LinkedIn URL</span>
			<input
				type="url"
				bind:value={linkedinUrl}
				placeholder="https://linkedin.com/in/you"
				class="field"
			/>
		</label>

		<label class="flex flex-col gap-2">
			<span class="label">GitHub URL or username</span>
			<input
				type="text"
				bind:value={githubUrl}
				placeholder="https://github.com/you"
				class="field"
			/>
		</label>

		<label class="flex flex-col gap-2">
			<span class="label">Résumé — PDF, image, or doc</span>
			<input
				type="file"
				accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
				bind:files={resumeFile}
				class="field text-sm file:mr-3 file:rounded-full file:border-0 file:bg-surface-2 file:px-3 file:py-1 file:text-ink"
			/>
			{#if savedResumeName}
				<span class="font-mono text-xs text-accent">
					✓ on file: {savedResumeName} — saved. upload a new file only to replace it.
				</span>
			{/if}
		</label>

		<div class="mt-2 flex items-center gap-4">
			<button type="submit" disabled={saving} class="btn">
				{saving ? 'Saving & parsing…' : 'Save profile'}
			</button>
			{#if hasContext && !result}
				<span class="text-sm text-muted">Pep already has material to work with.</span>
			{/if}
		</div>
	</form>

	{#if result}
		<p class="mt-5 text-sm {result.ok ? 'text-accent' : 'text-red-400'}">{result.message}</p>
		{#each result.warnings as w, i (i)}
			<p class="mt-1 font-mono text-xs text-muted">! {w}</p>
		{/each}
	{/if}
</section>
