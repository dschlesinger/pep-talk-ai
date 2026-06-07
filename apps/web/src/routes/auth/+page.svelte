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

	async function signInWithGithub() {
		message = '';
		const { error } = await supabase.auth.signInWithOAuth({
			provider: 'github',
			options: {
				redirectTo: `${page.url.origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`
			}
		});
		if (error) message = error.message;
	}
</script>

<div class="mx-auto max-w-sm">
	<h1 class="mb-1 text-2xl font-bold">Welcome back</h1>
	<p class="mb-6 text-sm text-slate-400">Sign in to get hyped up.</p>

	<button
		onclick={signInWithGithub}
		class="mb-6 w-full rounded bg-white px-4 py-2 font-medium text-slate-900 hover:bg-slate-200"
	>
		Continue with GitHub
	</button>

	<div class="mb-6 flex items-center gap-3 text-xs text-slate-500">
		<span class="h-px flex-1 bg-slate-800"></span>or<span class="h-px flex-1 bg-slate-800"></span>
	</div>

	<form class="flex flex-col gap-3" onsubmit={(e) => e.preventDefault()}>
		<input
			type="email"
			bind:value={email}
			placeholder="you@example.com"
			autocomplete="email"
			class="rounded border border-slate-700 bg-slate-900 px-3 py-2"
		/>
		<input
			type="password"
			bind:value={password}
			placeholder="Password"
			autocomplete="current-password"
			class="rounded border border-slate-700 bg-slate-900 px-3 py-2"
		/>
		<div class="flex gap-2">
			<button
				onclick={signIn}
				disabled={busy}
				class="flex-1 rounded bg-indigo-600 px-4 py-2 font-medium hover:bg-indigo-500 disabled:opacity-50"
			>
				Sign in
			</button>
			<button
				onclick={signUp}
				disabled={busy}
				class="flex-1 rounded bg-slate-800 px-4 py-2 font-medium hover:bg-slate-700 disabled:opacity-50"
			>
				Sign up
			</button>
		</div>
	</form>

	{#if message}
		<p class="mt-4 text-sm text-amber-400">{message}</p>
	{/if}
</div>
