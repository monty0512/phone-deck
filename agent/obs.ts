import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Control, ObsState } from '../shared/types.ts';

const sha = (text: string) => createHash('sha256').update(text).digest('base64');
const empty = (): ObsState => ({ connected: false, problem: null, scenes: [], scene: '', recording: false, recordMs: 0, streaming: false });

/** Talks to OBS on this computer through its own WebSocket server (protocol 5). */
export class Obs {
  private readonly settings: () => Control['obs'];
  private socket: WebSocket | null = null;
  private wanted = false;
  private retry: NodeJS.Timeout | undefined;
  private data = empty();
  private recordedAt = 0;
  private nextId = 0;
  private readonly waiting = new Map<string, (answer: any) => void>();

  constructor(settings: () => Control['obs']) { this.settings = settings; }

  state(): ObsState | null {
    if (!this.settings().enabled) return null;
    const { recording, recordMs } = this.data;
    return { ...this.data, recordMs: recording ? recordMs + Date.now() - this.recordedAt : 0 };
  }

  start(): void {
    this.wanted = true;
    if (!this.socket && this.settings().enabled) this.connect();
  }

  stop(): void {
    this.wanted = false;
    clearTimeout(this.retry);
    const old = this.socket;
    this.socket = null;
    old?.close();
    this.reset(null);
  }

  /** Connects if needed and waits for the outcome. */
  async probe(): Promise<ObsState | null> {
    if (!this.data.connected) this.data.problem = null;
    this.start();
    for (let i = 0; i < 30 && !this.data.scenes.length && !this.data.problem; i++) await sleep(100);
    return this.state();
  }

  /** The address or the password changed. */
  restart(): void {
    const { wanted } = this;
    this.stop();
    if (wanted) this.start();
  }

  private reset(problem: ObsState['problem']) {
    this.data = { ...empty(), problem };
    for (const resolve of this.waiting.values()) resolve(null);
    this.waiting.clear();
  }

  private connect() {
    const { port, password } = this.settings();
    const ws = (this.socket = new WebSocket(`ws://127.0.0.1:${port}`));
    const send = (op: number, d: object) => ws.send(JSON.stringify({ op, d }));
    ws.onmessage = (event) => {
      if (this.socket !== ws) return;
      let message: any;
      try { message = JSON.parse(String(event.data)); } catch { return; }
      const { op, d } = message;
      if (op === 0) {
        const a = d.authentication;
        // Scenes (4) and outputs (64) are the only news we use.
        send(1, { rpcVersion: 1, eventSubscriptions: 4 | 64, ...(a && { authentication: sha(sha(password + a.salt) + a.challenge) }) });
      } else if (op === 2) {
        this.data = { ...empty(), connected: true };
        void this.refresh();
      } else if (op === 5) void this.refresh();
      else if (op === 7) {
        this.waiting.get(d.requestId)?.(d.requestStatus.result ? (d.responseData ?? {}) : null);
        this.waiting.delete(d.requestId);
      }
    };
    ws.onclose = (event) => {
      if (this.socket !== ws) return;
      this.socket = null;
      this.reset(event.code === 4009 ? 'password' : 'closed');
      clearTimeout(this.retry);
      this.retry = setTimeout(() => { if (this.wanted) this.start(); }, 5000);
    };
    ws.onerror = () => {}; // "close" always follows.
  }

  private request(requestType: string, requestData?: object): Promise<any> {
    const ws = this.socket;
    if (!ws || !this.data.connected) return Promise.resolve(null);
    return new Promise((resolve) => {
      const requestId = String(++this.nextId);
      const timer = setTimeout(() => { this.waiting.delete(requestId); resolve(null); }, 5000);
      this.waiting.set(requestId, (answer) => { clearTimeout(timer); resolve(answer); });
      ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
    });
  }

  private async refresh() {
    const ws = this.socket;
    const [scenes, record, stream] = await Promise.all([this.request('GetSceneList'), this.request('GetRecordStatus'), this.request('GetStreamStatus')]);
    if (this.socket !== ws || !this.data.connected) return;
    this.recordedAt = Date.now();
    this.data = {
      connected: true, problem: null,
      // OBS lists them from the bottom up.
      scenes: scenes ? scenes.scenes.map((s: any) => s.sceneName).reverse() : this.data.scenes,
      scene: scenes?.currentProgramSceneName ?? this.data.scene,
      recording: record?.outputActive ?? false, recordMs: record?.outputDuration ?? 0, streaming: stream?.outputActive ?? false,
    };
  }

  async setScene(sceneName: string): Promise<boolean> { return (await this.request('SetCurrentProgramScene', { sceneName })) !== null; }
  async toggleRecord(): Promise<boolean> { return (await this.request('ToggleRecord')) !== null; }
}
