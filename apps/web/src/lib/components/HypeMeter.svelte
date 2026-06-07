<script lang="ts">
	/** A vibrant energy bar (0-100) that fills with the brand gradient. */
	let { value = 30 }: { value?: number } = $props();
	const clamped = $derived(Math.max(0, Math.min(100, value)));
</script>

<div class="w-full">
	<div class="mb-2 flex items-end justify-between">
		<span class="label">Hype level</span>
		<span class="gradient-text font-mono text-2xl font-semibold">{Math.round(clamped)}</span>
	</div>
	<div class="h-3 w-full overflow-hidden rounded-full bg-surface-2">
		<div
			class="h-full rounded-full transition-[width] duration-700 ease-out"
			style="width:{clamped}%; background-image: var(--gradient-brand); box-shadow: 0 0 16px -2px rgba(236,72,153,0.6)"
		></div>
	</div>
</div>
