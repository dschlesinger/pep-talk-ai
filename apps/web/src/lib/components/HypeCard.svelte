<script lang="ts">
	/** Shareable summary of a session's hype boost. */
	let {
		hypeStart,
		hypeEnd,
		highlights = [],
		summary = '',
		date = ''
	}: {
		hypeStart: number;
		hypeEnd: number;
		highlights?: string[];
		summary?: string;
		date?: string;
	} = $props();

	const delta = $derived(hypeEnd - hypeStart);
</script>

<div
	class="rounded-2xl border border-slate-700 bg-gradient-to-br from-indigo-900/60 to-slate-900 p-8"
>
	<p class="mb-2 text-center text-xs tracking-widest text-indigo-300 uppercase">Hype boost</p>
	<div class="flex items-center justify-center gap-4 text-6xl font-extrabold">
		<span class="text-slate-500">{hypeStart}</span>
		<span class="text-indigo-400">→</span>
		<span class="text-emerald-400">{hypeEnd}</span>
	</div>
	<p class="mt-1 text-center text-sm font-medium text-emerald-300">
		{delta >= 0 ? '+' : ''}{delta} points
	</p>

	{#if summary}
		<p class="mt-5 text-center text-slate-200">{summary}</p>
	{/if}

	{#if highlights.length}
		<ul class="mx-auto mt-5 max-w-md space-y-1.5">
			{#each highlights as h, i (i)}
				<li class="text-sm text-amber-200">🌟 {h}</li>
			{/each}
		</ul>
	{/if}

	{#if date}
		<p class="mt-6 text-center text-xs text-slate-500">{date}</p>
	{/if}
</div>
