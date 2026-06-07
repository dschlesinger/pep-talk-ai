<script lang="ts">
	/**
	 * Lightweight CSS confetti. Each increment of `burst` spawns a fresh wave of
	 * pieces that animate out and clean themselves up. No external dependency.
	 */
	let { burst = 0 }: { burst?: number } = $props();

	type Piece = { id: number; left: number; delay: number; color: string; rotate: number };
	let pieces = $state<Piece[]>([]);
	let seq = 0;

	const colors = ['#a855f7', '#c026d3', '#ec4899', '#fb7185', '#fb923c', '#fdba74'];

	$effect(() => {
		// Re-run whenever `burst` changes (and skip the initial 0).
		if (burst <= 0) return;
		const wave: Piece[] = Array.from({ length: 80 }, () => ({
			id: seq++,
			left: Math.random() * 100,
			delay: Math.random() * 0.3,
			color: colors[Math.floor(Math.random() * colors.length)]!,
			rotate: Math.random() * 360
		}));
		pieces = [...pieces, ...wave];
		const ids = new Set(wave.map((p) => p.id));
		const timer = setTimeout(() => {
			pieces = pieces.filter((p) => !ids.has(p.id));
		}, 2600);
		return () => clearTimeout(timer);
	});
</script>

<div class="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
	{#each pieces as p (p.id)}
		<span
			class="confetti"
			style="left:{p.left}%; background:{p.color}; animation-delay:{p.delay}s; transform:rotate({p.rotate}deg)"
		></span>
	{/each}
</div>

<style>
	.confetti {
		position: absolute;
		top: -5vh;
		width: 10px;
		height: 14px;
		border-radius: 2px;
		opacity: 0.9;
		animation: fall 2.4s linear forwards;
	}
	@keyframes fall {
		0% {
			top: -5vh;
			opacity: 1;
		}
		100% {
			top: 105vh;
			opacity: 0.8;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.confetti {
			display: none;
		}
	}
</style>
