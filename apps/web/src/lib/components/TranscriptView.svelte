<script lang="ts">
	import { tick } from 'svelte';

	type Turn = { id: string; role: 'user' | 'agent'; text: string; final: boolean };
	let { turns }: { turns: Turn[] } = $props();

	let container = $state<HTMLDivElement | null>(null);

	// Keep the latest turn in view as the conversation grows.
	$effect(() => {
		void turns.length;
		tick().then(() => {
			if (container) container.scrollTop = container.scrollHeight;
		});
	});
</script>

<div
	bind:this={container}
	class="flex h-80 flex-col gap-2 overflow-y-auto rounded-lg bg-slate-900/60 p-4"
>
	{#if turns.length === 0}
		<p class="m-auto text-sm text-slate-500">The conversation transcript will appear here.</p>
	{/if}
	{#each turns as turn (turn.id)}
		<div class="flex {turn.role === 'user' ? 'justify-end' : 'justify-start'}">
			<div
				class="max-w-[80%] rounded-2xl px-3 py-2 text-sm {turn.role === 'user'
					? 'bg-indigo-600 text-white'
					: 'bg-slate-700 text-slate-100'} {turn.final ? '' : 'opacity-60'}"
			>
				{turn.text}
			</div>
		</div>
	{/each}
</div>
