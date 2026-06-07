<script lang="ts">
	import { page } from '$app/state';
	const user = $derived(page.data.user);
</script>

<section class="flex flex-col items-start gap-8 py-12 sm:py-20">
	<p class="label rise" style="animation-delay: 0ms">Personal hype agent</p>

	<h1
		class="rise max-w-3xl text-5xl font-extrabold tracking-tight sm:text-7xl"
		style="animation-delay: 60ms"
	>
		Talk it out.<br />
		<span class="text-muted">Walk away</span> <span class="text-accent">hyped.</span>
	</h1>

	<p class="rise max-w-xl text-lg leading-relaxed text-ink-soft" style="animation-delay: 140ms">
		Pep knows your résumé, GitHub, and LinkedIn — then talks you up out loud and measures exactly
		how far your confidence climbed.
	</p>

	<div class="rise flex items-center gap-4" style="animation-delay: 220ms">
		<a href={user ? '/session' : '/auth'} class="btn">
			{user ? 'Start a session' : 'Get started'}
		</a>
		<a href="/history" class="text-sm text-muted transition-colors hover:text-ink">
			See past sessions →
		</a>
	</div>

	<!-- Quiet proof-of-concept motif: the measured boost. -->
	<div
		class="rise panel mt-10 flex w-full max-w-md items-center gap-5 p-5"
		style="animation-delay: 320ms"
	>
		<div class="flex items-baseline gap-2 font-mono">
			<span class="text-3xl text-muted">5</span>
			<span class="text-muted">→</span>
			<span class="text-4xl font-semibold text-accent">9</span>
		</div>
		<div class="h-9 w-px bg-line-2"></div>
		<p class="text-sm text-muted">
			Every session is scored start-to-finish, then turned into a shareable card.
		</p>
	</div>
</section>
