import { describe, expect, test } from 'bun:test';
import { decodeMotion, encodeMotion, MOTION_BYTES, type Motion } from '../../src/net/motion';
import { createP2pMesh, DEFAULT_ICE_SERVERS } from '../../src/net/p2p';
import { SIGNAL_MAX } from '../../src/net/protocol';

const sampleMotion = (seq = 7, x = 123.5): Motion => ({
  mode: 'car',
  flags: 8,
  seq,
  time: 42_000,
  x,
  y: 1.5,
  z: -80.25,
  yaw: 1.25,
  vx: 12.5,
  vy: 0,
  vz: -4.25,
  extra: [0.5, -0.25, 0, 1],
});

const flush = async (ticks = 10): Promise<void> => {
  for (let i = 0; i < ticks; i++) await Promise.resolve();
};

class FakeDataChannel {
  binaryType: BinaryType = 'blob';
  readyState: RTCDataChannelState = 'connecting';
  bufferedAmount = 0;
  closed = false;
  sent: Array<ArrayBuffer | ArrayBufferView> = [];
  onopen: ((ev: Event) => unknown) | null = null;
  onmessage: ((ev: MessageEvent) => unknown) | null = null;
  onclose: ((ev: Event) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  peer?: FakeDataChannel;

  constructor(
    public readonly label: string,
    public readonly init?: RTCDataChannelInit,
  ) {}

  open(): void {
    this.readyState = 'open';
    this.onopen?.(new Event('open'));
  }

  send(data: ArrayBuffer | ArrayBufferView): void {
    if (this.readyState !== 'open') throw new Error('DataChannel is not open');
    this.sent.push(data);
    if (!this.peer || this.peer.closed) return;
    const buffer =
      data instanceof ArrayBuffer
        ? data.slice(0)
        : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
    this.peer.onmessage?.({ data: buffer } as MessageEvent);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.readyState = 'closed';
    this.onclose?.(new Event('close'));
  }
}

class FakePeerConnection {
  static instances: FakePeerConnection[] = [];

  signalingState: RTCSignalingState = 'stable';
  connectionState: RTCPeerConnectionState = 'new';
  localDescription: RTCSessionDescriptionInit | null = null;
  remoteDescription: RTCSessionDescriptionInit | null = null;
  closed = false;
  channels: FakeDataChannel[] = [];
  addedCandidates: RTCIceCandidateInit[] = [];
  setLocalCalls: Array<RTCSessionDescriptionInit | undefined> = [];
  setRemoteLog: string[] = [];
  nextOfferSdp = '';
  nextAnswerSdp = '';
  holdCreateOffer?: Promise<void>;
  holdSetRemote?: Promise<void>;
  onicecandidate: ((ev: RTCPeerConnectionIceEvent) => unknown) | null = null;
  ondatachannel: ((ev: RTCDataChannelEvent) => unknown) | null = null;
  onnegotiationneeded: ((ev: Event) => unknown) | null = null;
  onconnectionstatechange: ((ev: Event) => unknown) | null = null;

  constructor(public readonly config?: RTCConfiguration) {
    FakePeerConnection.instances.push(this);
  }

  createDataChannel(label: string, init?: RTCDataChannelInit): RTCDataChannel {
    const channel = new FakeDataChannel(label, init);
    this.channels.push(channel);
    return channel as unknown as RTCDataChannel;
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    if (this.holdCreateOffer) await this.holdCreateOffer;
    return {
      type: 'offer',
      sdp: this.nextOfferSdp || `v=0\r\no=offer-${FakePeerConnection.instances.indexOf(this)}`,
    };
  }

  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    return {
      type: 'answer',
      sdp: this.nextAnswerSdp || `v=0\r\no=answer-${FakePeerConnection.instances.indexOf(this)}`,
    };
  }

  async setLocalDescription(desc?: RTCSessionDescriptionInit): Promise<void> {
    this.setLocalCalls.push(desc);
    if (!desc) return;
    if (desc.type === 'rollback') {
      this.localDescription = null;
      this.signalingState = 'stable';
      return;
    }
    this.localDescription = { type: desc.type, sdp: desc.sdp };
    this.signalingState = desc.type === 'offer' ? 'have-local-offer' : 'stable';
  }

  async setRemoteDescription(desc: RTCSessionDescriptionInit): Promise<void> {
    this.setRemoteLog.push(`start:${desc.type}:${desc.sdp}`);
    if (this.holdSetRemote) await this.holdSetRemote;
    if (desc.type === 'offer') {
      if (this.signalingState === 'have-local-offer') {
        this.localDescription = null;
      }
      this.remoteDescription = { type: desc.type, sdp: desc.sdp };
      this.signalingState = 'have-remote-offer';
      this.setRemoteLog.push(`end:${desc.type}:${desc.sdp}`);
      return;
    }
    this.remoteDescription = { type: desc.type, sdp: desc.sdp };
    if (desc.type === 'answer') this.signalingState = 'stable';
    this.setRemoteLog.push(`end:${desc.type}:${desc.sdp}`);
  }

  async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.remoteDescription) throw new Error('remoteDescription not set');
    this.addedCandidates.push(candidate);
  }

  emitIce(candidate: RTCIceCandidateInit | null): void {
    const wrapped = candidate ? { ...candidate, toJSON: () => candidate } : null;
    this.onicecandidate?.({ candidate: wrapped } as unknown as RTCPeerConnectionIceEvent);
  }

  receiveChannel(channel: FakeDataChannel): void {
    this.channels.push(channel);
    this.ondatachannel?.({ channel } as unknown as RTCDataChannelEvent);
  }

  setConnectionState(state: RTCPeerConnectionState): void {
    this.connectionState = state;
    this.onconnectionstatechange?.(new Event('connectionstatechange'));
  }

  close(): void {
    this.closed = true;
    this.signalingState = 'closed';
  }
}

const FakeCtor = FakePeerConnection as unknown as typeof RTCPeerConnection;

const connectPair = async () => {
  FakePeerConnection.instances = [];
  const received0: Array<{ from: number; bytes: Uint8Array }> = [];
  const received1: Array<{ from: number; bytes: Uint8Array }> = [];
  const signals: Array<{ from: number; to: number; data: string }> = [];

  const mesh0 = createP2pMesh({
    you: 0,
    PeerConnection: FakeCtor,
    sendSignal: (to, data) => {
      signals.push({ from: 0, to, data });
      if (to === 1) void mesh1.signal(0, data);
    },
    onMotion: (from, bytes) => received0.push({ from, bytes }),
  });

  const mesh1 = createP2pMesh({
    you: 1,
    PeerConnection: FakeCtor,
    sendSignal: (to, data) => {
      signals.push({ from: 1, to, data });
      if (to === 0) void mesh0.signal(1, data);
    },
    onMotion: (from, bytes) => received1.push({ from, bytes }),
  });

  mesh0.sync([1]);
  mesh1.sync([0]);
  await flush();

  const pc0 = FakePeerConnection.instances[0]!;
  const pc1 = FakePeerConnection.instances[1]!;
  return { mesh0, mesh1, pc0, pc1, signals, received0, received1 };
};

describe('createP2pMesh', () => {
  test('falls back cleanly when RTCPeerConnection is unavailable', async () => {
    const sent: string[] = [];
    const mesh = createP2pMesh({
      you: 0,
      PeerConnection: undefined,
      sendSignal: (_to, data) => sent.push(data),
      onMotion: () => {},
    });

    expect(mesh.supported).toBe(false);
    expect(mesh.openMask()).toBe(0);
    mesh.sync([1, 2]);
    await mesh.signal(1, JSON.stringify({ sdp: { type: 'offer', sdp: 'v=0' } }));
    const mask = (1 << 1) | (1 << 2);
    expect(mesh.sendMotion(encodeMotion(sampleMotion()), mask)).toBe(mask);
    expect(sent).toEqual([]);
    mesh.remove(1);
    mesh.close();
  });

  test('completes offer/answer/ICE handshake and opens unordered motion DataChannel', async () => {
    const { mesh0, mesh1, pc0, pc1, signals } = await connectPair();

    expect(mesh0.supported).toBe(true);
    expect(mesh1.supported).toBe(true);
    expect(pc0.config?.iceServers).toEqual([...DEFAULT_ICE_SERVERS]);
    expect(pc0.channels).toHaveLength(1);
    expect(pc0.channels[0]!.label).toBe('motion');
    expect(pc0.channels[0]!.init).toEqual({ ordered: false, maxRetransmits: 0 });
    expect(pc0.channels[0]!.binaryType).toBe('arraybuffer');

    expect(pc0.signalingState).toBe('stable');
    expect(pc1.signalingState).toBe('stable');
    expect(signals.some(s => s.from === 0 && s.to === 1 && s.data.includes('"offer"'))).toBe(true);
    expect(signals.some(s => s.from === 1 && s.to === 0 && s.data.includes('"answer"'))).toBe(true);

    const ice0: RTCIceCandidateInit = { candidate: 'candidate:1 1 UDP 2122252543 1.2.3.4 5000' };
    const ice1: RTCIceCandidateInit = { candidate: 'candidate:2 1 UDP 2122252543 5.6.7.8 6000' };
    pc0.emitIce(ice0);
    pc1.emitIce(ice1);
    await flush();

    expect(pc1.addedCandidates).toEqual([ice0]);
    expect(pc0.addedCandidates).toEqual([ice1]);

    // Attach remote channel on polite responder and open both sides.
    const ch0 = pc0.channels[0]!;
    const ch1 = new FakeDataChannel('motion', { ordered: false, maxRetransmits: 0 });
    ch0.peer = ch1;
    ch1.peer = ch0;
    pc1.receiveChannel(ch1);
    expect(ch1.binaryType).toBe('arraybuffer');

    ch0.open();
    ch1.open();
    expect(mesh0.openMask()).toBe(1 << 1);
    expect(mesh1.openMask()).toBe(1 << 0);

    mesh0.close();
    mesh1.close();
  });

  test('buffers early ICE candidates until remote description arrives and drops oversized outgoing signals', async () => {
    FakePeerConnection.instances = [];
    const sent: Array<{ to: number; data: string }> = [];
    const mesh = createP2pMesh({
      you: 1,
      PeerConnection: FakeCtor,
      sendSignal: (to, data) => sent.push({ to, data }),
      onMotion: () => {},
    });

    const earlyIce: RTCIceCandidateInit = { candidate: 'candidate:early 1 UDP 1 1.1.1.1 1234' };
    await mesh.signal(0, JSON.stringify({ ice: earlyIce }));
    const pc = FakePeerConnection.instances[0]!;
    expect(pc.addedCandidates).toEqual([]);

    await mesh.signal(0, JSON.stringify({ sdp: { type: 'offer', sdp: 'v=0\r\n' } }));
    expect(pc.addedCandidates).toEqual([earlyIce]);

    // Oversized outgoing candidate must not be passed to sendSignal.
    pc.emitIce({ candidate: 'x'.repeat(SIGNAL_MAX + 1) });
    expect(sent.every(s => s.data.length <= SIGNAL_MAX)).toBe(true);
    expect(sent.some(s => s.data.includes('x'.repeat(100)))).toBe(false);

    mesh.close();
  });

  test('sendMotion delivers 32-byte frame, updates fallback mask, and respects bufferedAmount', async () => {
    const { mesh0, mesh1, pc0, pc1, received1 } = await connectPair();
    const ch0 = pc0.channels[0]!;
    const ch1 = new FakeDataChannel('motion', { ordered: false, maxRetransmits: 0 });
    ch0.peer = ch1;
    ch1.peer = ch0;
    pc1.receiveChannel(ch1);
    ch0.open();
    ch1.open();

    // Add peer 2 whose channel is still connecting (not open).
    mesh0.sync([1, 2]);
    const targetMask = (1 << 1) | (1 << 2);
    const frame = encodeMotion(sampleMotion(19, 250.5));

    const fallback = mesh0.sendMotion(frame, targetMask);
    expect(fallback).toBe(1 << 2);
    expect(received1).toHaveLength(1);
    expect(received1[0]!.from).toBe(0);
    expect(received1[0]!.bytes.byteLength).toBe(MOTION_BYTES);
    expect(decodeMotion(received1[0]!.bytes)).toEqual(decodeMotion(frame));

    // Ignore outgoing packets while bufferedAmount > 1024; leave peer bit in fallback mask.
    ch0.bufferedAmount = 1025;
    expect(mesh0.sendMotion(frame, targetMask)).toBe(targetMask);
    expect(received1).toHaveLength(1);

    // Wrong outgoing length falls back completely.
    ch0.bufferedAmount = 0;
    expect(mesh0.sendMotion(new Uint8Array(10), targetMask)).toBe(targetMask);
    expect(received1).toHaveLength(1);

    // Incoming malformed messages are dropped safely.
    ch1.onmessage?.({ data: new ArrayBuffer(12) } as MessageEvent);
    ch1.onmessage?.({ data: 'not-binary' } as MessageEvent);
    expect(received1).toHaveLength(1);

    mesh0.close();
    mesh1.close();
  });

  test('remove and close tear down channels and connections; malformed signals are ignored', async () => {
    const { mesh0, mesh1, pc0, pc1 } = await connectPair();
    const ch0 = pc0.channels[0]!;

    // Malformed / invalid signals must never throw.
    await mesh0.signal(1, '{not json');
    await mesh0.signal(1, '');
    await mesh0.signal(1, 'null');
    await mesh0.signal(1, JSON.stringify({ sdp: { type: 'bogus', sdp: 'x' } }));
    await mesh0.signal(1, JSON.stringify({ ice: 'bad' }));
    await mesh0.signal(1, JSON.stringify({}));
    await mesh0.signal(0, JSON.stringify({ sdp: { type: 'offer', sdp: 'self' } }));
    await mesh0.signal(99, JSON.stringify({ sdp: { type: 'offer', sdp: 'oob' } }));
    await mesh0.signal(1, 'a'.repeat(SIGNAL_MAX + 1));

    // Dropping via remove closes both DataChannel and RTCPeerConnection.
    mesh0.remove(1);
    expect(ch0.closed).toBe(true);
    expect(pc0.closed).toBe(true);
    expect(mesh0.openMask()).toBe(0);

    // Dropping via close closes remaining peers.
    mesh0.sync([2]);
    const pc2 = FakePeerConnection.instances.at(-1)!;
    const ch2 = pc2.channels[0]!;
    mesh0.close();
    expect(ch2.closed).toBe(true);
    expect(pc2.closed).toBe(true);

    // Further calls after close are safe no-ops.
    mesh0.sync([3]);
    await mesh0.signal(3, JSON.stringify({ sdp: { type: 'offer', sdp: 'after-close' } }));
    expect(mesh0.openMask()).toBe(0);

    mesh1.close();
    expect(pc1.closed).toBe(true);
  });

  test('resolves glare safely: impolite keeps offer, polite rolls back and answers', async () => {
    FakePeerConnection.instances = [];
    const sentFrom0: string[] = [];
    const sentFrom1: string[] = [];

    const mesh0 = createP2pMesh({
      you: 0,
      PeerConnection: FakeCtor,
      sendSignal: (_to, data) => sentFrom0.push(data),
      onMotion: () => {},
    });
    const mesh1 = createP2pMesh({
      you: 1,
      PeerConnection: FakeCtor,
      sendSignal: (_to, data) => sentFrom1.push(data),
      onMotion: () => {},
    });

    // Impolite peer starts an offer and enters have-local-offer.
    mesh0.sync([1]);
    await flush();
    const pc0 = FakePeerConnection.instances[0]!;
    expect(pc0.signalingState).toBe('have-local-offer');
    const offer0 = sentFrom0[0]!;

    // Polite peer also enters have-local-offer (simulating simultaneous offer glare).
    await mesh1.signal(0, JSON.stringify({ ice: { candidate: 'candidate:wait' } }));
    const pc1 = FakePeerConnection.instances[1]!;
    await pc1.setLocalDescription({ type: 'offer', sdp: 'v=0\r\no=competing-1' });
    expect(pc1.signalingState).toBe('have-local-offer');

    // Impolite peer ignores the colliding offer from polite peer.
    await mesh0.signal(1, JSON.stringify({ sdp: { type: 'offer', sdp: 'v=0\r\no=competing-1' } }));
    expect(pc0.signalingState).toBe('have-local-offer');
    expect(pc0.remoteDescription).toBeNull();

    // Polite peer rolls back its local offer, accepts offer0, and emits an answer.
    await mesh1.signal(0, offer0);
    expect(pc1.setLocalCalls.some(desc => desc?.type === 'rollback')).toBe(true);
    expect(pc1.signalingState).toBe('stable');
    const answer1 = sentFrom1.find(s => s.includes('"answer"'))!;
    expect(answer1).toBeTruthy();

    // Impolite peer applies the answer and settles to stable.
    await mesh0.signal(1, answer1);
    expect(pc0.signalingState).toBe('stable');

    mesh0.close();
    mesh1.close();
  });

  test('serializes concurrent signal() calls for the same peer', async () => {
    FakePeerConnection.instances = [];
    const mesh = createP2pMesh({
      you: 1,
      PeerConnection: FakeCtor,
      sendSignal: () => {},
      onMotion: () => {},
    });

    let releaseFirst!: () => void;
    const firstGate = new Promise<void>(resolve => {
      releaseFirst = resolve;
    });

    // Trigger peer creation so we can gate the first setRemoteDescription call.
    const iceOnly = mesh.signal(0, JSON.stringify({ ice: { candidate: 'candidate:init' } }));
    const pc = FakePeerConnection.instances[0]!;
    pc.holdSetRemote = firstGate;

    const p1 = mesh.signal(0, JSON.stringify({ sdp: { type: 'offer', sdp: 'o=first' } }));
    const p2 = mesh.signal(0, JSON.stringify({ sdp: { type: 'offer', sdp: 'o=second' } }));
    await flush();

    // Second offer must wait until the first signal finishes completely.
    expect(pc.setRemoteLog).toEqual(['start:offer:o=first']);

    pc.holdSetRemote = undefined;
    releaseFirst();
    await Promise.all([iceOnly, p1, p2]);

    expect(pc.setRemoteLog).toEqual([
      'start:offer:o=first',
      'end:offer:o=first',
      'start:offer:o=second',
      'end:offer:o=second',
    ]);
    expect(pc.addedCandidates).toEqual([{ candidate: 'candidate:init' }]);
    mesh.close();
  });

  test('cleans up failed peer connection and creates fresh offer on next sync()', async () => {
    FakePeerConnection.instances = [];
    const sent: Array<{ to: number; data: string }> = [];
    const mesh = createP2pMesh({
      you: 0,
      PeerConnection: FakeCtor,
      sendSignal: (to, data) => sent.push({ to, data }),
      onMotion: () => {},
    });

    mesh.sync([1]);
    await flush();
    expect(FakePeerConnection.instances).toHaveLength(1);
    const pc0 = FakePeerConnection.instances[0]!;
    const ch0 = pc0.channels[0]!;
    ch0.open();
    expect(mesh.openMask()).toBe(1 << 1);
    const initialOffers = sent.filter(s => s.data.includes('"offer"')).length;
    expect(initialOffers).toBe(1);

    // Transitioning to failed removes the dead entry and tears down channel and pc.
    pc0.setConnectionState('failed');
    expect(ch0.closed).toBe(true);
    expect(pc0.closed).toBe(true);
    expect(mesh.openMask()).toBe(0);

    // Next sync([1]) allocates a fresh RTCPeerConnection and sends a fresh offer.
    mesh.sync([1]);
    await flush();
    expect(FakePeerConnection.instances).toHaveLength(2);
    const pc1 = FakePeerConnection.instances[1]!;
    expect(pc1).not.toBe(pc0);
    expect(pc1.closed).toBe(false);
    expect(sent.filter(s => s.data.includes('"offer"')).length).toBe(2);

    mesh.close();
  });
});
