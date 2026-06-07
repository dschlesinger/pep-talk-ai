<script lang="ts">
	import HypeCard from '$lib/components/HypeCard.svelte';
	let { data } = $props();
	const c = $derived(data.card);
</script>

<section class="rise mx-auto max-w-lg py-10">
	<p class="label mb-5 text-center">A Pep Talk AI hype card</p>
	<HypeCard
		hypeStart={c.hype_start ?? 0}
		hypeEnd={c.hype_end ?? 0}
		highlights={(c.highlights ?? []) as string[]}
		summary={c.summary ?? ''}
		date={new Date(c.created_at).toLocaleDateString()}
	/>
	<p class="mt-8 text-center">
		<a href="/" class="gradient-text font-semibold">Get your own hype →</a>
	</p>
</section>
