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
				message: 'Saved! Your hype agent will use this next session.',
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

<section class="mx-auto max-w-lg">
	<h1 class="mb-1 text-2xl font-bold">Your profile</h1>
	<p class="mb-6 text-sm text-slate-400">
		Give Pep the material to hype you with. The more it knows, the more specific the hype.
	</p>

	<form class="flex flex-col gap-4" onsubmit={save}>
		<label class="flex flex-col gap-1 text-sm">
			<span class="text-slate-300">LinkedIn URL</span>
			<input
				type="url"
				bind:value={linkedinUrl}
				placeholder="https://linkedin.com/in/you"
				class="rounded border border-slate-700 bg-slate-900 px-3 py-2"
			/>
		</label>

		<label class="flex flex-col gap-1 text-sm">
			<span class="text-slate-300">GitHub URL or username</span>
			<input
				type="text"
				bind:value={githubUrl}
				placeholder="https://github.com/you"
				class="rounded border border-slate-700 bg-slate-900 px-3 py-2"
			/>
		</label>

		<label class="flex flex-col gap-1 text-sm">
			<span class="text-slate-300">Résumé (PDF / image / doc)</span>
			<input
				type="file"
				accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
				bind:files={resumeFile}
				class="rounded border border-slate-700 bg-slate-900 px-3 py-2 file:mr-3 file:rounded file:border-0 file:bg-slate-700 file:px-3 file:py-1 file:text-slate-100"
			/>
			{#if savedResumeName}
				<span class="text-xs text-emerald-400/80"
					>✓ On file: {savedResumeName} — saved. Upload a new file only to replace it.</span
				>
			{/if}
		</label>

		<button
			type="submit"
			disabled={saving}
			class="rounded-lg bg-indigo-600 px-5 py-2 font-semibold hover:bg-indigo-500 disabled:opacity-50"
		>
			{saving ? 'Saving & parsing…' : 'Save profile'}
		</button>
	</form>

	{#if hasContext && !result}
		<p class="mt-4 text-sm text-emerald-400">✓ Pep already has some material to work with.</p>
	{/if}

	{#if result}
		<p class="mt-4 text-sm {result.ok ? 'text-emerald-400' : 'text-rose-400'}">{result.message}</p>
		{#each result.warnings as w, i (i)}
			<p class="mt-1 text-xs text-amber-400">⚠ {w}</p>
		{/each}
	{/if}
</section>
