// Direct WebRTC DataChannel mesh for 32-byte motion frames, signaled via room `t: 'signal'`.
import { MOTION_BYTES } from './motion';
import { MOST_PLAYERS, SIGNAL_MAX } from './protocol';

export interface P2pSignalPayload {
  sdp?: { type: RTCSdpType; sdp: string };
  ice?: RTCIceCandidateInit;
}
export interface P2pOptions {
  you: number;
  sendSignal(to: number, data: string): void;
  onMotion(from: number, bytes: Uint8Array): void;
  iceServers?: RTCIceServer[];
  /** Optional injectable constructor for unit tests. */
  PeerConnection?: typeof RTCPeerConnection;
}
export interface P2pMesh {
  readonly supported: boolean;
  /** Ensures peer connections exist for each remote id and drops stale ones. */
  sync(peerIds: Iterable<number>): void;
  /** Handles an incoming signal JSON payload from `from`. */
  signal(from: number, data: string): Promise<void>;
  /** Sends a motion frame over open P2P channels; returns fallback WS bitmask. */
  sendMotion(bytes: Uint8Array, targetMask: number): number;
  /** Bitmask of peers with an open direct DataChannel. */
  openMask(): number;
  remove(id: number): void;
  close(): void;
}
export const DEFAULT_ICE_SERVERS: readonly RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
];
const CHANNEL_LABEL = 'motion';
const MAX_BUFFERED_BYTES = 1024;
const MAX_PENDING_ICE = 64;
const SDP_TYPES = new Set<RTCSdpType>(['offer', 'answer', 'pranswer', 'rollback']);
interface PeerEntry {
  id: number;
  polite: boolean;
  pc: RTCPeerConnection;
  dc?: RTCDataChannel;
  making: boolean;
  settingAnswer: boolean;
  ice: RTCIceCandidateInit[];
  tail: Promise<void>;
}
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isPeer = (id: number, you: number): boolean =>
  Number.isInteger(id) && id >= 0 && id < MOST_PLAYERS && id !== you;
const isDead = (pc: RTCPeerConnection): boolean =>
  pc.connectionState === 'failed' || pc.connectionState === 'closed';
const tryClose = (x?: { close(): void }) => {
  try {
    x?.close();
  } catch {}
};
const dropDc = (dc?: RTCDataChannel) => {
  if (dc) dc.onopen = dc.onmessage = dc.onclose = dc.onerror = null;
  tryClose(dc);
};
function parseSignal(data: string): P2pSignalPayload | null {
  if (typeof data !== 'string' || !data || data.length > SIGNAL_MAX) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isObj(raw)) return null;
  const out: P2pSignalPayload = {};
  const { sdp, ice } = raw;
  if (sdp !== undefined) {
    if (!isObj(sdp) || typeof sdp.sdp !== 'string' || !SDP_TYPES.has(sdp.type as RTCSdpType))
      return null;
    out.sdp = { type: sdp.type as RTCSdpType, sdp: sdp.sdp };
  }
  if (ice !== undefined) {
    if (!isObj(ice) || (ice.candidate !== undefined && typeof ice.candidate !== 'string'))
      return null;
    out.ice = ice as RTCIceCandidateInit;
  }
  return out.sdp || out.ice ? out : null;
}
const noop = () => {};
const NOOP_MESH: P2pMesh = {
  supported: false,
  sync: noop,
  signal: async () => {},
  sendMotion: (_b, mask) => mask,
  openMask: () => 0,
  remove: noop,
  close: noop,
};
export function createP2pMesh(options: P2pOptions): P2pMesh {
  const PeerConnection = options.PeerConnection ?? globalThis.RTCPeerConnection;
  if (!PeerConnection) return NOOP_MESH;
  const { you } = options;
  const iceServers = options.iceServers ? [...options.iceServers] : [...DEFAULT_ICE_SERVERS];
  const peers = new Map<number, PeerEntry>();
  let closed = false;
  const alive = (e: PeerEntry) => !closed && peers.get(e.id) === e;
  const emit = (to: number, payload: P2pSignalPayload) => {
    const data = closed ? '' : JSON.stringify(payload);
    if (data && data.length <= SIGNAL_MAX) options.sendSignal(to, data);
  };
  const applyLocal = async (e: PeerEntry, desc: RTCSessionDescriptionInit) => {
    await e.pc.setLocalDescription(desc);
    const d = e.pc.localDescription ?? desc;
    if (alive(e) && d.type && d.sdp) emit(e.id, { sdp: { type: d.type, sdp: d.sdp } });
  };
  const addIce = (e: PeerEntry, ice: RTCIceCandidateInit) =>
    alive(e) ? e.pc.addIceCandidate(ice).catch(noop) : Promise.resolve();
  const remove = (id: number) => {
    const e = peers.get(id);
    if (!e) return;
    peers.delete(id);
    e.ice.length = 0;
    dropDc(e.dc);
    e.dc = undefined;
    e.pc.onicecandidate =
      e.pc.ondatachannel =
      e.pc.onnegotiationneeded =
      e.pc.onconnectionstatechange =
        null;
    tryClose(e.pc);
  };
  const attach = (e: PeerEntry, dc: RTCDataChannel) => {
    if (e.dc === dc) return;
    dropDc(e.dc);
    dc.binaryType = 'arraybuffer';
    e.dc = dc;
    dc.onmessage = ({ data }) => {
      if (alive(e) && data instanceof ArrayBuffer && data.byteLength === MOTION_BYTES)
        options.onMotion(e.id, new Uint8Array(data));
    };
    dc.onclose = () => {
      if (e.dc === dc) e.dc = undefined;
      if (peers.get(e.id) === e && isDead(e.pc)) remove(e.id);
    };
  };
  const makeOffer = async (e: PeerEntry) => {
    if (!alive(e) || e.making || e.pc.signalingState !== 'stable') return;
    e.making = true;
    try {
      const offer = await e.pc.createOffer();
      if (alive(e) && e.pc.signalingState === 'stable') await applyLocal(e, offer);
    } catch {}
    e.making = false;
  };
  const ensure = (id: number): PeerEntry => {
    const existing = peers.get(id);
    if (existing) return existing;
    const pc = new PeerConnection({ iceServers });
    const e: PeerEntry = {
      id,
      polite: you > id,
      pc,
      making: false,
      settingAnswer: false,
      ice: [],
      tail: Promise.resolve(),
    };
    peers.set(id, e);
    pc.onicecandidate = ({ candidate: c }) =>
      alive(e) && c && emit(id, { ice: c.toJSON ? c.toJSON() : c });
    pc.ondatachannel = ({ channel }) =>
      alive(e) && channel.label === CHANNEL_LABEL && attach(e, channel);
    pc.onnegotiationneeded = () => void makeOffer(e);
    pc.onconnectionstatechange = () => {
      if (peers.get(id) === e && isDead(pc)) remove(id);
    };
    if (!e.polite) {
      attach(e, pc.createDataChannel(CHANNEL_LABEL, { ordered: false, maxRetransmits: 0 }));
      void makeOffer(e);
    }
    return e;
  };
  const handleSdp = async (e: PeerEntry, sdp: NonNullable<P2pSignalPayload['sdp']>) => {
    const { pc } = e;
    const ready = !e.making && (pc.signalingState === 'stable' || e.settingAnswer);
    const collision = sdp.type === 'offer' && !ready;
    if (collision && !e.polite) return;
    try {
      if (collision && pc.signalingState === 'have-local-offer') {
        await pc.setLocalDescription({ type: 'rollback' });
        if (!alive(e)) return;
      }
      e.settingAnswer = sdp.type === 'answer';
      await pc.setRemoteDescription(sdp).finally(() => (e.settingAnswer = false));
      if (!alive(e)) return;
      for (const ice of e.ice.splice(0)) await addIce(e, ice);
      if (sdp.type === 'offer' && alive(e)) await applyLocal(e, await pc.createAnswer());
    } catch {}
  };
  return {
    supported: true,
    sync(peerIds) {
      if (closed) return;
      const keep = new Set([...peerIds].filter(id => isPeer(id, you)));
      for (const id of [...peers.keys()]) if (!keep.has(id)) remove(id);
      for (const id of keep) ensure(id);
    },
    signal(from, data) {
      const payload = !closed && isPeer(from, you) ? parseSignal(data) : null;
      if (!payload) return Promise.resolve();
      const e = ensure(from);
      const run = async () => {
        if (!alive(e)) return;
        if (payload.sdp) await handleSdp(e, payload.sdp);
        if (!payload.ice || !alive(e)) return;
        if (e.pc.remoteDescription) await addIce(e, payload.ice);
        else if (e.ice.length < MAX_PENDING_ICE) e.ice.push(payload.ice);
      };
      const next = e.tail.then(run, run);
      e.tail = next.catch(noop);
      return next;
    },
    sendMotion(bytes, mask) {
      if (closed || bytes.byteLength !== MOTION_BYTES || !mask) return mask;
      let fallback = mask;
      for (const [id, { dc }] of peers) {
        if (!(mask & (1 << id)) || dc?.readyState !== 'open') continue;
        if (dc.bufferedAmount > MAX_BUFFERED_BYTES) continue;
        try {
          dc.send(bytes.slice());
          fallback &= ~(1 << id);
        } catch {}
      }
      return fallback;
    },
    openMask: () =>
      [...peers].reduce((m, [id, p]) => (p.dc?.readyState === 'open' ? m | (1 << id) : m), 0),
    remove,
    close() {
      if (closed) return;
      closed = true;
      for (const id of [...peers.keys()]) remove(id);
    },
  };
}
