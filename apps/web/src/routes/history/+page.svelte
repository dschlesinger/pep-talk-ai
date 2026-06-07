<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';

	let { data, form } = $props();
	let expanded = $state<string | null>(null);

	type Turn = { role: 'user' | 'agent'; text: string };

	/** The shared slug for a session, preferring a just-submitted result. */
	function slugFor(s: { id: string; share_slug: string | null }): string | null {
		if (form?.shared && form.id === s.id) return form.slug;
		return s.share_slug;
	}

	function shareUrl(slug: string): string {
		return `${page.url.origin}/hype/${slug}`;
	}
</script>

<section class="flex flex-col gap-6">
	<h1 class="text-2xl font-bold">Your sessions</h1>

	{#if data.sessions.length === 0}
		<p class="text-slate-400">
			No sessions yet. <a href="/session" class="text-indigo-400 underline">Start a hype session</a> to
			see your boost here.
		</p>
	{/if}

	{#each data.sessions as s (s.id)}
		{@const highlights = (s.highlights ?? []) as string[]}
		{@const transcript = (s.transcript ?? []) as Turn[]}
		{@const slug = slugFor(s)}
		<article class="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
			<div class="flex items-start justify-between gap-4">
				<div>
					<div class="flex items-center gap-2 text-2xl font-bold">
						<span class="text-slate-500">{s.hype_start ?? '–'}</span>
						<span class="text-indigo-400">→</span>
						<span class="text-emerald-400">{s.hype_end ?? '–'}</span>
					</div>
					<p class="mt-1 text-xs text-slate-500">{new Date(s.created_at).toLocaleString()}</p>
				</div>
				<form method="POST" action="?/share" use:enhance>
					<input type="hidden" name="id" value={s.id} />
					{#if slug}
						<span class="text-xs text-emerald-400">Public ✓</span>
					{:else}
						<button class="rounded bg-slate-800 px-3 py-1 text-sm hover:bg-slate-700">
							Share my hype
						</button>
					{/if}
				</form>
			</div>

			{#if s.summary}
				<p class="mt-3 text-sm text-slate-300">{s.summary}</p>
			{/if}

			{#if highlights.length}
				<ul class="mt-3 space-y-1">
					{#each highlights as h, i (i)}
						<li class="text-sm text-amber-200">🌟 {h}</li>
					{/each}
				</ul>
			{/if}

			{#if slug}
				<div class="mt-3 flex items-center gap-2 text-xs">
					<span class="text-slate-400">Public card:</span>
					<a href={shareUrl(slug)} class="text-indigo-400 underline" target="_blank"
						>{shareUrl(slug)}</a
					>
				</div>
			{/if}

			{#if transcript.length}
				<button
					class="mt-3 text-xs text-slate-400 hover:text-slate-200"
					onclick={() => (expanded = expanded === s.id ? null : s.id)}
				>
					{expanded === s.id ? 'Hide' : 'Show'} transcript
				</button>
				{#if expanded === s.id}
					<div class="mt-2 flex flex-col gap-1 rounded-lg bg-slate-950/60 p-3">
						{#each transcript as turn, i (i)}
							<p class="text-sm">
								<span class={turn.role === 'user' ? 'text-indigo-300' : 'text-emerald-300'}>
									{turn.role === 'user' ? 'You' : 'Pep'}:
								</span>
								<span class="text-slate-300">{turn.text}</span>
							</p>
						{/each}
					</div>
				{/if}
			{/if}
		</article>
	{/each}
</section>
