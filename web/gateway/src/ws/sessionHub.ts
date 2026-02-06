import type http from "node:http";
import type { Duplex } from "node:stream";
import type { FastifyBaseLogger } from "fastify";
import { WebSocketServer, type WebSocket } from "ws";
import { z } from "zod";
import type { AuthStore } from "../auth/authStore.js";
import type { WsTokenStore } from "../auth/wsTokenStore.js";
import type { IWebSessionBridge, BridgeSessionEvent } from "../bridge/types.js";
import type { CommandContract } from "../contracts/commandContract.js";
import type { RoomStore } from "../rooms/roomStore.js";

const wsMessageSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("room.command"),
    command: z.string(),
    data: z.unknown(),
  }),
  z.object({
    op: z.literal("room.reply"),
    data: z.unknown(),
  }),
  z.object({
    op: z.literal("heartbeat"),
    ts: z.number(),
  }),
]);

interface HubDeps {
  bridge: IWebSessionBridge;
  authStore: AuthStore;
  wsTokenStore: WsTokenStore;
  roomStore: RoomStore;
  contract: CommandContract;
  logger: FastifyBaseLogger;
}

interface ConnContext {
  ws: WebSocket;
  userId: string;
  roomId: string;
  bridgeSessionId: string;
  seq: number;
  onEvent: (event: BridgeSessionEvent) => void;
}

export class SessionHub {
  private readonly wss = new WebSocketServer({ noServer: true });
  private readonly userConn = new Map<string, ConnContext>();
  private readonly commandWhitelist: Set<string>;

  constructor(private readonly deps: HubDeps) {
    this.commandWhitelist = new Set(deps.contract.clientCommands);
  }

  async handleUpgrade(request: http.IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    const requestUrl = request.url ?? "/";
    const url = new URL(requestUrl, `http://${request.headers.host ?? "localhost"}`);
    const token = url.searchParams.get("token");

    if (!token) {
      socket.destroy();
      return;
    }

    const consumed = this.deps.wsTokenStore.consume(token);
    if (!consumed) {
      socket.destroy();
      return;
    }

    this.wss.handleUpgrade(request, socket, head, (ws) => {
      void this.onConnection(ws, consumed.userId, consumed.roomId);
    });
  }

  private async onConnection(ws: WebSocket, userId: string, roomId: string): Promise<void> {
    const creds = this.deps.authStore.getCredentials(userId);
    if (!creds) {
      ws.close(4001, "invalid user");
      return;
    }

    const room = this.deps.roomStore.getRoom(roomId);
    if (!room || !room.players.includes(userId)) {
      ws.close(4003, "invalid room");
      return;
    }

    let bridgeSessionId = "";
    try {
      const bridgeSession = await this.deps.bridge.createSession(creds.username, creds.password);
      bridgeSessionId = bridgeSession.sessionId;
      await this.deps.bridge.subscribe(bridgeSessionId);
    } catch (err) {
      this.deps.logger.error({ err, userId }, "failed to create bridge session");
      ws.close(4500, "bridge unavailable");
      return;
    }

    const prev = this.userConn.get(userId);
    if (prev) {
      prev.ws.close(4002, "replaced by new connection");
    }

    const context: ConnContext = {
      ws,
      userId,
      roomId,
      bridgeSessionId,
      seq: 1,
      onEvent: (event) => {
        if (event.sessionId !== bridgeSessionId) return;
        this.sendJson(ws, {
          op: "room.notify",
          command: event.command,
          data: event.data,
          isRequest: event.isRequest,
          seq: context.seq++,
        });
      },
    };

    this.userConn.set(userId, context);
    this.deps.bridge.on("sessionEvent", context.onEvent);

    this.sendJson(ws, {
      op: "room.state",
      state: "connected",
    });

    ws.on("message", (raw) => {
      void this.onMessage(context, raw.toString("utf8"));
    });

    ws.on("close", () => {
      void this.closeConnection(context, "closed");
    });

    ws.on("error", (err) => {
      this.deps.logger.warn({ err, userId }, "ws error");
    });
  }

  private async onMessage(context: ConnContext, raw: string): Promise<void> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.sendJson(context.ws, {
        op: "error",
        code: "INVALID_JSON",
        message: "message must be valid JSON",
      });
      return;
    }

    const result = wsMessageSchema.safeParse(parsed);
    if (!result.success) {
      this.sendJson(context.ws, {
        op: "error",
        code: "INVALID_MESSAGE",
        message: result.error.issues.map((it) => it.message).join("; "),
      });
      return;
    }

    const msg = result.data;
    if (msg.op === "heartbeat") {
      this.sendJson(context.ws, {
        op: "room.state",
        state: "connected",
      });
      return;
    }

    if (msg.op === "room.command") {
      if (!this.commandWhitelist.has(msg.command)) {
        this.deps.logger.warn({ command: msg.command, userId: context.userId }, "unknown command from web client");
        this.sendJson(context.ws, {
          op: "error",
          code: "UNKNOWN_COMMAND",
          message: `command '${msg.command}' is not allowed by contract`,
        });
        return;
      }

      try {
        await this.deps.bridge.command(context.bridgeSessionId, msg.command, msg.data);
      } catch (err) {
        this.deps.logger.error({ err, command: msg.command }, "bridge command failed");
        this.sendJson(context.ws, {
          op: "error",
          code: "BRIDGE_COMMAND_FAILED",
          message: "failed to send command to bridge",
        });
      }
      return;
    }

    try {
      await this.deps.bridge.reply(context.bridgeSessionId, msg.data);
    } catch (err) {
      this.deps.logger.error({ err }, "bridge reply failed");
      this.sendJson(context.ws, {
        op: "error",
        code: "BRIDGE_REPLY_FAILED",
        message: "failed to send reply to bridge",
      });
    }
  }

  private async closeConnection(context: ConnContext, reason: string): Promise<void> {
    this.userConn.delete(context.userId);
    this.deps.bridge.off("sessionEvent", context.onEvent);

    try {
      await this.deps.bridge.closeSession(context.bridgeSessionId);
    } catch (err) {
      this.deps.logger.warn({ err, sessionId: context.bridgeSessionId }, "bridge close failed");
    }

    this.sendJson(context.ws, {
      op: "room.state",
      state: "closed",
      reason,
    });
  }

  private sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState !== ws.OPEN) return;
    ws.send(JSON.stringify(payload));
  }

  async commandForUser(userId: string, command: string, data: unknown): Promise<boolean> {
    const conn = this.userConn.get(userId);
    if (!conn) return false;
    await this.deps.bridge.command(conn.bridgeSessionId, command, data);
    return true;
  }
}
