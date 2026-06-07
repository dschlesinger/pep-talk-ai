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

<div bind:this={container} class="panel flex h-80 flex-col gap-2.5 overflow-y-auto p-5">
	{#if turns.length === 0}
		<p class="m-auto text-sm text-faint">The conversation transcript will appear here.</p>
	{/if}
	{#each turns as turn (turn.id)}
		<div class="flex {turn.role === 'user' ? 'justify-end' : 'justify-start'}">
			<div
				class="max-w-[80%] rounded-2xl px-3.5 py-2 text-sm {turn.role === 'user'
					? 'text-white'
					: 'bg-surface-2 text-ink-soft'} {turn.final ? '' : 'opacity-60'}"
				style={turn.role === 'user' ? 'background-image: var(--gradient-brand)' : ''}
			>
				{turn.text}
			</div>
		</div>
	{/each}
</div>
