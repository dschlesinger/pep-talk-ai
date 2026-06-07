<script lang="ts">
	import { page } from '$app/state';
	const user = $derived(page.data.user);
</script>

<section class="py-12 text-center">
	<h1 class="mb-4 text-5xl font-extrabold tracking-tight">
		Your personal <span class="text-indigo-400">hype agent</span>
	</h1>
	<p class="mx-auto mb-8 max-w-xl text-lg text-slate-400">
		Upload your résumé, GitHub, and LinkedIn. Then talk to an AI that knows your wins and pumps you
		up — and measures exactly how much your hype went up.
	</p>
	<a
		href={user ? '/session' : '/auth'}
		class="inline-block rounded-lg bg-indigo-600 px-6 py-3 font-semibold hover:bg-indigo-500"
	>
		{user ? 'Start a hype session' : 'Get started'}
	</a>
</section>
