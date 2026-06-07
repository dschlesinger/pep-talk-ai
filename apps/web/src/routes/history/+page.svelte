<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';

	let { data, form } = $props();
	let expanded = $state<string | null>(null);

	type Turn = { role: 'user' | 'agent'; text: string };

	// A session is written the moment its call ends (status 'scoring') and updated
	// once the agent finishes scoring. While any session is still scoring, refresh
	// the list so its boost fills in without a manual reload.
	const hasScoring = $derived(data.sessions.some((s) => s.status === 'scoring'));

	$effect(() => {
		if (!hasScoring) return;
		const timer = setInterval(() => void invalidateAll(), 2500);
		return () => clearInterval(timer);
	});

	/** The shared slug for a session, preferring a just-submitted result. */
	function slugFor(s: { id: string; share_slug: string | null }): string | null {
		if (form?.shared && form.id === s.id) return form.slug;
		return s.share_slug;
	}

	/** Whether a session is currently public, reflecting a just-submitted action. */
	function isPublic(s: { id: string; is_public: boolean }): boolean {
		if (form?.shared && form.id === s.id) return true;
		if (form?.unshared && form.id === s.id) return false;
		return s.is_public;
	}

	function shareUrl(slug: string): string {
		return `${page.url.origin}/hype/${slug}`;
	}
</script>

<section class="rise mx-auto max-w-2xl">
	<p class="label mb-3">Step 03 — your boosts</p>
	<h1 class="mb-2 text-4xl font-bold tracking-tight">History</h1>
	<p class="mb-10 text-ink-soft">Every session, scored and replayable. Share the ones you love.</p>

	{#if data.sessions.length === 0}
		<div class="panel p-8 text-center">
			<p class="text-muted">
				No sessions yet. <a href="/session" class="gradient-text font-semibold">Start a session →</a
				>
			</p>
		</div>
	{/if}

	<div class="flex flex-col gap-4">
		{#each data.sessions as s (s.id)}
			{@const highlights = (s.highlights ?? []) as string[]}
			{@const transcript = (s.transcript ?? []) as Turn[]}
			{@const slug = slugFor(s)}
			{@const published = isPublic(s)}
			{@const scoring = s.status === 'scoring'}
			{@const failed = s.status === 'failed'}
			<article class="panel p-6">
				<div class="flex items-start justify-between gap-4">
					<div>
						{#if scoring}
							<span class="inline-flex items-center gap-2 font-mono text-lg text-muted">
								<span class="spinner" aria-hidden="true"></span> Scoring…
							</span>
						{:else if failed}
							<span class="font-mono text-lg text-danger">Scoring unavailable</span>
						{:else}
							<div class="flex items-baseline gap-3 font-mono">
								<span class="text-3xl text-muted">{s.hype_start ?? '–'}</span>
								<span class="text-faint">→</span>
								<span class="gradient-text text-4xl font-semibold">{s.hype_end ?? '–'}</span>
							</div>
						{/if}
						<p class="mt-1.5 font-mono text-xs text-faint">
							{new Date(s.created_at).toLocaleString()}
						</p>
					</div>
					<div class="flex items-center gap-2">
						<!-- Share only makes sense once there's a scored boost to show. -->
						{#if scoring || failed}
							<!-- no share action while unscored -->
						{:else if published}
							<form method="POST" action="?/unshare" use:enhance>
								<input type="hidden" name="id" value={s.id} />
								<button class="btn-ghost px-4 py-1.5 text-sm">Make private</button>
							</form>
						{:else}
							<form method="POST" action="?/share" use:enhance>
								<input type="hidden" name="id" value={s.id} />
								<button class="btn px-4 py-1.5 text-sm">Share</button>
							</form>
						{/if}
						<form
							method="POST"
							action="?/delete"
							use:enhance={({ cancel }) => {
								if (!confirm('Delete this session permanently? This cannot be undone.')) cancel();
							}}
						>
							<input type="hidden" name="id" value={s.id} />
							<button
								class="px-2 text-muted transition-colors hover:text-danger"
								aria-label="Delete session"
							>
								✕
							</button>
						</form>
					</div>
				</div>

				{#if s.summary}
					<p class="mt-4 text-sm leading-relaxed text-ink-soft">{s.summary}</p>
				{/if}

				{#if highlights.length}
					<ul class="mt-3 space-y-1.5">
						{#each highlights as h, i (i)}
							<li class="flex gap-2 text-sm text-ink-soft">
								<span class="gradient-text">★</span><span>{h}</span>
							</li>
						{/each}
					</ul>
				{/if}

				{#if published && slug}
					<div class="mt-4 flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2">
						<span class="label">Public</span>
						<a
							href={shareUrl(slug)}
							target="_blank"
							class="truncate font-mono text-xs text-accent hover:underline">{shareUrl(slug)}</a
						>
					</div>
				{/if}

				{#if transcript.length}
					<button
						class="mt-4 font-mono text-xs text-muted transition-colors hover:text-ink"
						onclick={() => (expanded = expanded === s.id ? null : s.id)}
					>
						{expanded === s.id ? '− hide transcript' : '+ show transcript'}
					</button>
					{#if expanded === s.id}
						<div class="mt-3 flex flex-col gap-1.5 rounded-lg bg-bg/60 p-4">
							{#each transcript as turn, i (i)}
								<p class="text-sm">
									<span class={turn.role === 'user' ? 'gradient-text font-medium' : 'text-sky'}>
										{turn.role === 'user' ? 'You' : 'Pep'}:
									</span>
									<span class="text-ink-soft">{turn.text}</span>
								</p>
							{/each}
						</div>
					{/if}
				{/if}
			</article>
		{/each}
	</div>
</section>
