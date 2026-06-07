<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';

	const supabase = $derived(page.data.supabase);
	const redirectTo = $derived(page.url.searchParams.get('redirectTo') ?? '/profile');

	let email = $state('');
	let password = $state('');
	let message = $state('');
	let busy = $state(false);

	async function signIn() {
		busy = true;
		message = '';
		const { error } = await supabase.auth.signInWithPassword({ email, password });
		busy = false;
		if (error) message = error.message;
		else await goto(redirectTo);
	}

	async function signUp() {
		busy = true;
		message = '';
		const { error } = await supabase.auth.signUp({
			email,
			password,
			options: {
				emailRedirectTo: `${page.url.origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`
			}
		});
		busy = false;
		message = error ? error.message : 'Check your email to confirm your account.';
	}

	async function signInWithGoogle() {
		message = '';
		const { error } = await supabase.auth.signInWithOAuth({
			provider: 'google',
			options: {
				redirectTo: `${page.url.origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`
			}
		});
		if (error) message = error.message;
	}
</script>

<div class="rise mx-auto max-w-sm py-10">
	<p class="label mb-3">Welcome back</p>
	<h1 class="mb-8 text-3xl font-bold tracking-tight">Sign in to get hyped.</h1>

	<button onclick={signInWithGoogle} class="btn-ghost mb-6 w-full">Continue with Google</button>

	<div class="mb-6 flex items-center gap-4">
		<span class="h-px flex-1 bg-line"></span>
		<span class="label">or</span>
		<span class="h-px flex-1 bg-line"></span>
	</div>

	<form class="flex flex-col gap-3" onsubmit={(e) => e.preventDefault()}>
		<input
			type="email"
			bind:value={email}
			placeholder="you@example.com"
			autocomplete="email"
			class="field"
		/>
		<input
			type="password"
			bind:value={password}
			placeholder="Password"
			autocomplete="current-password"
			class="field"
		/>
		<div class="mt-1 flex gap-3">
			<button onclick={signIn} disabled={busy} class="btn flex-1">Sign in</button>
			<button onclick={signUp} disabled={busy} class="btn-ghost flex-1">Create account</button>
		</div>
	</form>

	{#if message}
		<p class="mt-5 text-sm text-accent">{message}</p>
	{/if}
</div>
