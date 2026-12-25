// The few parts of the Cloudflare runtime that this server uses.
declare module 'cloudflare:workers' {
  export interface SqlCursor {
    toArray(): Record<string, string | number | null>[];
  }
  export interface DurableStorage {
    sql: { exec(query: string, ...bindings: (string | number)[]): SqlCursor };
    transactionSync<T>(run: () => T): T;
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    deleteAll(): Promise<void>;
    getAlarm(): Promise<number | null>;
    setAlarm(at: number): Promise<void>;
  }
  /** The server's end of a WebSocket that lives on while its object sleeps. */
  export interface ServerSocket {
    readonly readyState: number;
    send(data: string | Uint8Array<ArrayBuffer>): void;
    close(code: number, reason: string): void;
    serializeAttachment(value: unknown): void;
    deserializeAttachment(): unknown;
  }
  export interface DurableState {
    storage: DurableStorage;
    acceptWebSocket(socket: ServerSocket): void;
    getWebSockets(): ServerSocket[];
    setWebSocketAutoResponse(pair: WebSocketRequestResponsePair): void;
    blockConcurrencyWhile<T>(run: () => Promise<T>): Promise<T>;
  }
  export abstract class DurableObject<Env = unknown> {
    protected readonly ctx: DurableState;
    protected readonly env: Env;
    constructor(ctx: DurableState, env: Env);
  }
}

declare class WebSocketRequestResponsePair {
  constructor(request: string, response: string);
}
declare const WebSocketPair: new () => {
  0: unknown;
  1: import('cloudflare:workers').ServerSocket;
};
