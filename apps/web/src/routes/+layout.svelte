<script lang="ts">
	import './layout.css';
	import favicon from '$lib/assets/favicon.svg';
	import { invalidate, goto } from '$app/navigation';
	import { onMount } from 'svelte';

	let { data, children } = $props();
	let { supabase, session, user } = $derived(data);

	// Re-run load functions (which read the session) whenever auth state changes.
	onMount(() => {
		const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
			if (newSession?.expires_at !== session?.expires_at) {
				invalidate('supabase:auth');
			}
		});
		return () => sub.subscription.unsubscribe();
	});

	async function logout() {
		await supabase.auth.signOut();
		await goto('/auth');
	}
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>

<div class="min-h-screen bg-slate-950 text-slate-100">
	<header class="flex items-center justify-between border-b border-slate-800 px-6 py-4">
		<a href="/" class="text-lg font-bold tracking-tight">⚡ Pep Talk AI</a>
		<nav class="flex items-center gap-4 text-sm">
			{#if user}
				<a href="/profile" class="hover:text-white/90">Profile</a>
				<a href="/session" class="hover:text-white/90">Hype me</a>
				<a href="/history" class="hover:text-white/90">History</a>
				<button onclick={logout} class="rounded bg-slate-800 px-3 py-1 hover:bg-slate-700">
					Log out
				</button>
			{:else}
				<a href="/auth" class="rounded bg-indigo-600 px-3 py-1 hover:bg-indigo-500">Sign in</a>
			{/if}
		</nav>
	</header>
	<main class="mx-auto max-w-4xl px-6 py-10">
		{@render children()}
	</main>
</div>
