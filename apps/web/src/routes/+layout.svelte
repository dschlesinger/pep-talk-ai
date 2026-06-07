<script lang="ts">
	import './layout.css';
	import { invalidate, goto } from '$app/navigation';
	import { page } from '$app/state';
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

	const navItems = [
		{ href: '/profile', label: 'Profile' },
		{ href: '/session', label: 'Session' },
		{ href: '/history', label: 'History' }
	];
</script>

<svelte:head><title>Pep Talk</title></svelte:head>

<div class="flex min-h-screen flex-col">
	<header class="sticky top-0 z-40 border-b border-line bg-bg/70 backdrop-blur-xl">
		<div class="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
			<a href="/" class="flex items-center gap-2.5">
				<span class="h-2 w-2 rounded-full bg-accent shadow-[0_0_12px_var(--color-accent)]"></span>
				<span class="text-[15px] font-semibold tracking-tight">Pep&nbsp;Talk</span>
			</a>

			<nav class="flex items-center gap-1">
				{#if user}
					{#each navItems as item (item.href)}
						<a
							href={item.href}
							class="rounded-full px-3.5 py-1.5 text-sm transition-colors hover:bg-surface-2 {page
								.url.pathname === item.href
								? 'text-ink'
								: 'text-muted'}"
						>
							{item.label}
						</a>
					{/each}
					<button onclick={logout} class="ml-2 text-sm text-muted transition-colors hover:text-ink">
						Sign out
					</button>
				{:else}
					<a href="/auth" class="btn text-sm">Sign in</a>
				{/if}
			</nav>
		</div>
	</header>

	<main class="mx-auto w-full max-w-5xl flex-1 px-6 py-14">
		{@render children()}
	</main>

	<footer class="border-t border-line">
		<div class="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
			<span class="label">Pep Talk AI</span>
			<span class="label">Hype, measured</span>
		</div>
	</footer>
</div>
