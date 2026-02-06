import type { WsClientMessage, WsServerMessage } from "../types/gateway";

interface WsCallbacks {
  onNotify: (msg: Extract<WsServerMessage, { op: "room.notify" }>) => void;
  onState: (msg: Extract<WsServerMessage, { op: "room.state" }>) => void;
  onError: (msg: Extract<WsServerMessage, { op: "error" }>) => void;
}

export class GameWsClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private reconnectDeadline = 0;
  private isClosedByClient = false;

  constructor(
    private readonly tokenProvider: () => Promise<string>,
    private readonly makeWsUrl: (token: string) => string,
    private readonly callbacks: WsCallbacks,
  ) {}

  async connect(): Promise<void> {
    this.isClosedByClient = false;
    this.reconnectDeadline = Date.now() + 10_000;
    await this.connectInternal();
  }

  disconnect(): void {
    this.isClosedByClient = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  send(msg: WsClientMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  private async connectInternal(): Promise<void> {
    const wsToken = await this.tokenProvider();
    const wsUrl = this.makeWsUrl(wsToken);

    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.callbacks.onState({ op: "room.state", state: "connected" });
    };

    ws.onmessage = (event) => {
      let msg: WsServerMessage;
      try {
        msg = JSON.parse(String(event.data)) as WsServerMessage;
      } catch {
        this.callbacks.onError({ op: "error", code: "INVALID_MESSAGE", message: "invalid ws message" });
        return;
      }

      if (msg.op === "room.notify") {
        this.callbacks.onNotify(msg);
        return;
      }

      if (msg.op === "room.state") {
        this.callbacks.onState(msg);
        return;
      }

      this.callbacks.onError(msg);
    };

    ws.onerror = () => {
      this.callbacks.onState({ op: "room.state", state: "reconnecting", reason: "socket error" });
    };

    ws.onclose = () => {
      this.ws = null;
      if (this.isClosedByClient) return;

      if (Date.now() > this.reconnectDeadline) {
        this.callbacks.onState({ op: "room.state", state: "closed", reason: "reconnect timeout" });
        return;
      }

      this.callbacks.onState({ op: "room.state", state: "reconnecting", reason: "socket closed" });
      this.reconnectTimer = window.setTimeout(() => {
        void this.connectInternal();
      }, 1000);
    };
  }
}
