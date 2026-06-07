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

<div class="panel relative overflow-hidden p-8">
	<div
		class="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full opacity-40 blur-3xl"
		style="background-image: var(--gradient-brand)"
	></div>

	<p class="label mb-4">Hype boost</p>
	<div class="flex items-baseline justify-center gap-4 font-mono">
		<span class="text-5xl text-muted">{hypeStart}</span>
		<span class="text-2xl text-faint">→</span>
		<span class="gradient-text text-7xl font-semibold">{hypeEnd}</span>
	</div>
	<p class="mt-2 text-center text-sm font-medium text-accent">
		{delta >= 0 ? '+' : ''}{delta} points
	</p>

	{#if summary}
		<p class="mt-6 text-center leading-relaxed text-ink-soft">{summary}</p>
	{/if}

	{#if highlights.length}
		<ul class="mx-auto mt-6 max-w-md space-y-2">
			{#each highlights as h, i (i)}
				<li class="flex gap-2 text-sm text-ink-soft">
					<span class="gradient-text">★</span>
					<span>{h}</span>
				</li>
			{/each}
		</ul>
	{/if}

	{#if date}
		<p class="mt-8 text-center font-mono text-xs text-faint">{date}</p>
	{/if}
</div>
