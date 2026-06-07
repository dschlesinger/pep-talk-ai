<script lang="ts">
	import HypeCard from '$lib/components/HypeCard.svelte';
	let { data } = $props();
	const c = $derived(data.card);
</script>

<section class="mx-auto max-w-lg py-8">
	<p class="mb-4 text-center text-sm text-slate-400">A Pep Talk AI hype card ⚡</p>
	<HypeCard
		hypeStart={c.hype_start ?? 0}
		hypeEnd={c.hype_end ?? 0}
		highlights={(c.highlights ?? []) as string[]}
		summary={c.summary ?? ''}
		date={new Date(c.created_at).toLocaleDateString()}
	/>
	<p class="mt-6 text-center text-sm">
		<a href="/" class="text-indigo-400 underline">Get your own hype →</a>
	</p>
</section>
