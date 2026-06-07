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

	type Status = 'idle' | 'connecting' | 'live' | 'ended' | 'error';
	type Turn = { id: string; role: 'user' | 'agent'; text: string; final: boolean };

	let status = $state<Status>('idle');
	let errorMsg = $state('');
	let turns = $state<Turn[]>([]);
	let hype = $state(30);
	let burst = $state(0);
	let lastReason = $state('');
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
			room.registerRpcMethod(RPC_SUPER_HYPE, handleSuperHype);

			await room.connect(serverUrl, token);
			await room.localParticipant.setMicrophoneEnabled(true);
			status = 'live';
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

	onDestroy(() => {
		void room?.disconnect();
	});
</script>

<ConfettiBurst {burst} />

<section class="flex flex-col gap-6">
	<div class="flex items-center justify-between">
		<h1 class="text-2xl font-bold">Hype session</h1>
		{#if status === 'idle' || status === 'ended' || status === 'error'}
			<button
				onclick={start}
				class="rounded-lg bg-indigo-600 px-5 py-2 font-semibold hover:bg-indigo-500"
			>
				{status === 'idle' ? 'Start talking' : 'Start again'}
			</button>
		{:else if status === 'connecting'}
			<span class="text-sm text-slate-400">Connecting…</span>
		{:else}
			<button
				onclick={stop}
				class="rounded-lg bg-rose-600 px-5 py-2 font-semibold hover:bg-rose-500"
			>
				End session
			</button>
		{/if}
	</div>

	<HypeMeter value={hype} />

	{#if lastReason}
		<p class="text-center text-sm font-medium text-amber-300">🎉 {lastReason}</p>
	{/if}

	{#if status === 'error'}
		<p class="text-sm text-rose-400">Couldn't start the session: {errorMsg}</p>
	{/if}
	{#if status === 'live'}
		<p class="text-sm text-emerald-400">🎙️ Listening — talk to Pep!</p>
	{/if}

	<TranscriptView {turns} />
</section>

<!-- Remote agent audio is attached here. -->
<div bind:this={audioContainer} class="hidden"></div>
