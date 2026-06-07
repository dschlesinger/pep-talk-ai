<script lang="ts">
	import { onDestroy } from 'svelte';
	import {
		Room,
		RoomEvent,
		Track,
		type RemoteTrack,
		type Participant,
		type TranscriptionSegment
	} from 'livekit-client';
	import type { RpcInvocationData } from 'livekit-client';
	import type { SuperHypePayload } from '@pep/shared/types';
	import { RPC_SUPER_HYPE } from '@pep/shared/types';
	import HypeMeter from '$lib/components/HypeMeter.svelte';
	import TranscriptView from '$lib/components/TranscriptView.svelte';
	import ConfettiBurst from '$lib/components/ConfettiBurst.svelte';

	type Status = 'idle' | 'connecting' | 'waiting' | 'live' | 'ended' | 'error';
	type Turn = { id: string; role: 'user' | 'agent'; text: string; final: boolean };

	let status = $state<Status>('idle');
	let errorMsg = $state('');
	let turns = $state<Turn[]>([]);
	let hype = $state(30);
	let burst = $state(0);
	let lastReason = $state('');
	let muted = $state(false);
	let audioContainer = $state<HTMLDivElement | null>(null);

	let room: Room | null = null;

	function upsertSegments(segments: TranscriptionSegment[], participant?: Participant) {
		const role: Turn['role'] = participant?.isLocal ? 'user' : 'agent';
		const next = [...turns];
		for (const seg of segments) {
			const turn: Turn = { id: seg.id, role, text: seg.text, final: seg.final };
			const idx = next.findIndex((t) => t.id === seg.id);
			if (idx >= 0) next[idx] = turn;
			else next.push(turn);
		}
		turns = next;
	}

	function attachTrack(track: RemoteTrack) {
		if (track.kind === Track.Kind.Audio && audioContainer) {
			// LiveKit manages this audio element; the container is hidden and not
			// otherwise touched by Svelte, so direct attachment is safe.
			// eslint-disable-next-line svelte/no-dom-manipulating
			audioContainer.appendChild(track.attach());
		}
	}

	async function handleSuperHype(data: RpcInvocationData): Promise<string> {
		try {
			const { reason, level } = JSON.parse(data.payload) as SuperHypePayload;
			const bump = level === 'max' ? 50 : level === 'high' ? 30 : 15;
			hype = Math.min(100, hype + bump);
			lastReason = reason;
			burst += 1;
		} catch {
			// Ignore malformed payloads rather than reject the RPC.
		}
		return 'ok';
	}

	async function start() {
		status = 'connecting';
		errorMsg = '';
		muted = false;
		try {
			const res = await fetch('/api/token', { method: 'POST' });
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { message?: string };
				throw new Error(body.message ?? `Token request failed (${res.status})`);
			}
			const { serverUrl, token } = (await res.json()) as { serverUrl: string; token: string };

			room = new Room();
			room.on(RoomEvent.TranscriptionReceived, upsertSegments);
			room.on(RoomEvent.TrackSubscribed, attachTrack);
			room.on(RoomEvent.Disconnected, () => {
				status = 'ended';
			});
			// The agent worker joins as a remote participant a few seconds after we
			// connect. We stay in 'waiting' (spinner) until it does, so the UI never
			// claims Pep is listening before he actually is.
			room.on(RoomEvent.ParticipantConnected, () => {
				if (status === 'waiting') status = 'live';
			});
			room.registerRpcMethod(RPC_SUPER_HYPE, handleSuperHype);

			await room.connect(serverUrl, token);
			await room.localParticipant.setMicrophoneEnabled(true);
			// If the agent raced ahead and is already present, go live immediately;
			// otherwise wait for ParticipantConnected.
			status = room.remoteParticipants.size > 0 ? 'live' : 'waiting';
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : String(e);
			status = 'error';
		}
	}

	async function stop() {
		await room?.disconnect();
		room = null;
		status = 'ended';
	}

	// Toggles the local microphone so the user can pause Pep from hearing them
	// without ending the session.
	async function toggleMute() {
		if (!room) return;
		muted = !muted;
		await room.localParticipant.setMicrophoneEnabled(!muted);
	}

	onDestroy(() => {
		void room?.disconnect();
	});

	const statusLabel = $derived(
		status === 'live'
			? 'Listening'
			: status === 'connecting'
				? 'Connecting'
				: status === 'waiting'
					? 'Waking up Pep'
					: status === 'ended'
						? 'Session ended'
						: status === 'error'
							? 'Error'
							: 'Ready'
	);

	// True from the moment the user clicks until Pep is ready to listen.
	const isPreparing = $derived(status === 'connecting' || status === 'waiting');
</script>

<ConfettiBurst {burst} />

<section class="rise mx-auto max-w-2xl">
	<div class="mb-8 flex items-end justify-between">
		<div>
			<p class="label mb-3">Step 02 — talk to Pep</p>
			<h1 class="text-4xl font-bold tracking-tight">Session</h1>
		</div>

		{#if status === 'idle' || status === 'ended' || status === 'error'}
			<button onclick={start} class="btn">
				{status === 'idle' ? 'Start talking' : 'Start again'}
			</button>
		{:else if isPreparing}
			<span class="inline-flex items-center gap-2 font-mono text-sm text-muted">
				<span class="spinner" aria-hidden="true"></span>
				{status === 'connecting' ? 'Connecting…' : 'Waking up Pep…'}
			</span>
		{:else}
			<div class="flex items-center gap-2">
				<button onclick={toggleMute} class="btn-ghost" aria-pressed={muted}>
					{muted ? 'Unmute' : 'Mute'}
				</button>
				<button onclick={stop} class="btn-ghost">End session</button>
			</div>
		{/if}
	</div>

	<div class="panel p-6">
		<div class="mb-5 flex items-center gap-2.5">
			{#if isPreparing}
				<span class="spinner" aria-hidden="true"></span>
			{:else}
				<span
					class="h-2 w-2 rounded-full {status === 'live' && !muted
						? 'animate-pulse bg-accent shadow-[0_0_10px_var(--color-accent)]'
						: status === 'live' && muted
							? 'bg-muted'
							: status === 'error'
								? 'bg-red-400'
								: 'bg-faint'}"
				></span>
			{/if}
			<span class="label">{status === 'live' && muted ? 'Muted' : statusLabel}</span>
			{#if status === 'live' && muted}
				<span class="text-sm text-muted">— Pep can't hear you, hit unmute to keep going</span>
			{:else if status === 'live'}
				<span class="text-sm text-muted">— talk naturally, Pep is listening</span>
			{:else if status === 'waiting'}
				<span class="text-sm text-muted">— hang tight, Pep is getting ready</span>
			{/if}
		</div>

		<HypeMeter value={hype} />

		{#if lastReason}
			<p class="mt-4 text-sm text-accent">★ {lastReason}</p>
		{/if}
		{#if status === 'error'}
			<p class="mt-4 text-sm text-danger">{errorMsg}</p>
		{/if}
	</div>

	<div class="mt-6">
		<TranscriptView {turns} />
	</div>
</section>

<!-- Remote agent audio is attached here. -->
<div bind:this={audioContainer} class="hidden"></div>
