<script lang="ts">
	/** A celebratory energy bar (0-100) that pulses when it jumps. */
	let { value = 30 }: { value?: number } = $props();
	const clamped = $derived(Math.max(0, Math.min(100, value)));
</script>

<div class="w-full">
	<div class="mb-1 flex justify-between text-xs text-slate-400">
		<span>Hype</span>
		<span>{Math.round(clamped)}%</span>
	</div>
	<div class="h-3 w-full overflow-hidden rounded-full bg-slate-800">
		<div
			class="h-full rounded-full bg-gradient-to-r from-indigo-500 via-pink-500 to-amber-400 transition-[width] duration-700 ease-out"
			style="width:{clamped}%"
		></div>
	</div>
</div>
