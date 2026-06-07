<script lang="ts">
	import { untrack } from 'svelte';
	import { beforeNavigate, invalidateAll } from '$app/navigation';

	let { data } = $props();

	// Seed the form once from server data; the fields are user-edited thereafter.
	let githubUrl = $state(untrack(() => data.profile?.github_url ?? ''));
	let resumeFile = $state<FileList | null>(null);
	let linkedinFile = $state<FileList | null>(null);
	let saving = $state(false);
	let result = $state<{ ok: boolean; message: string; warnings: string[] } | null>(null);

	const hasContext = $derived(Boolean(data.profile?.profile_text));
	// Storage path looks like "<userId>/<timestamp>-<filename>"; show the filename.
	const filenameFromPath = (path: string | null | undefined) =>
		path?.split('/').pop()?.replace(/^\d+-/, '') ?? null;
	const savedResumeName = $derived(filenameFromPath(data.profile?.resume_path));
	const savedLinkedinName = $derived(filenameFromPath(data.profile?.linkedin_pdf_path));

	async function save(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		result = null;
		const fd = new FormData();
		fd.set('github_url', githubUrl);
		if (resumeFile?.[0]) fd.set('resume', resumeFile[0]);
		if (linkedinFile?.[0]) fd.set('linkedin_pdf', linkedinFile[0]);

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
			// Refresh server data so the "on file" hint and saved-state reflect
			// the write without needing a manual reload.
			await invalidateAll();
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

	// Saving (especially résumé parsing) can take a while. If the user navigates
	// away mid-save they'd return to a form that looks empty until the write
	// lands — so warn before leaving rather than letting work appear lost.
	beforeNavigate((nav) => {
		if (saving && !confirm('Your profile is still saving. Leave anyway?')) {
			nav.cancel();
		}
	});
</script>

<section class="rise mx-auto max-w-xl">
	<p class="label mb-3">Step 01 — your material</p>
	<h1 class="mb-2 text-4xl font-bold tracking-tight">Profile</h1>
	<p class="mb-10 text-ink-soft">
		The more Pep knows, the more specific — and believable — the hype.
	</p>

	<form class="flex flex-col gap-6" onsubmit={save}>
		<label class="flex flex-col gap-2">
			<span class="label">LinkedIn PDF — your profile, parsed by Pep</span>
			<input
				type="file"
				accept=".pdf"
				bind:files={linkedinFile}
				class="field text-sm file:mr-3 file:rounded-full file:border-0 file:bg-surface-2 file:px-3 file:py-1 file:text-ink"
			/>
			<span class="text-xs text-muted">
				How to get it: open your profile on <span class="text-ink-soft">linkedin.com</span> → click
				<span class="text-ink-soft">More</span> (under your name/headline) →
				<span class="text-ink-soft">Save to PDF</span>. Upload that file here and Pep reads your
				real experience, not just the link.
			</span>
			{#if savedLinkedinName}
				<span class="font-mono text-xs text-accent">
					✓ on file: {savedLinkedinName} — saved. upload a new file only to replace it.
				</span>
			{/if}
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
		<p class="mt-5 text-sm {result.ok ? 'text-accent' : 'text-danger'}">{result.message}</p>
		{#each result.warnings as w, i (i)}
			<p class="mt-1 font-mono text-xs text-muted">! {w}</p>
		{/each}
	{/if}
</section>
