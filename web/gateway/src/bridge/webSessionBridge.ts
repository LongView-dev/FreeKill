import { EventEmitter } from "node:events";
import { createHash } from "node:crypto";
import type { FastifyBaseLogger } from "fastify";
import type { GatewayConfig } from "../config.js";
import { normalizeFromBridge, normalizeToBridge } from "../utils/cborJson.js";
import { makeId } from "../utils/random.js";
import { JsonRpcSocketClient } from "./jsonRpcSocketClient.js";
import type { BridgeCreateSessionResult, BridgeSessionEvent, IWebSessionBridge } from "./types.js";

class SocketWebSessionBridge extends EventEmitter implements IWebSessionBridge {
  private readonly rpc: JsonRpcSocketClient;
  private readonly unsubMap = new Map<string, () => void>();

  constructor(socketPath: string, private readonly logger: FastifyBaseLogger) {
    super();
    this.rpc = new JsonRpcSocketClient(socketPath);
  }

  async createSession(username: string, password: string): Promise<BridgeCreateSessionResult> {
    const result = (await this.rpc.call("session.create", { username, password })) as BridgeCreateSessionResult;
    if (!result?.sessionId) {
      throw new Error("invalid bridge response for session.create");
    }
    return result;
  }

  async closeSession(sessionId: string): Promise<{ ok: boolean }> {
    const unsub = this.unsubMap.get(sessionId);
    if (unsub) {
      unsub();
      this.unsubMap.delete(sessionId);
    }
    const result = (await this.rpc.call("session.close", { sessionId })) as { ok: boolean };
    return result ?? { ok: true };
  }

  async command(sessionId: string, command: string, data: unknown): Promise<{ ok: boolean }> {
    const result = (await this.rpc.call("session.command", {
      sessionId,
      command,
      data: normalizeToBridge(data),
    })) as { ok: boolean };
    return result ?? { ok: true };
  }

  async reply(sessionId: string, data: unknown): Promise<{ ok: boolean }> {
    const result = (await this.rpc.call("session.reply", {
      sessionId,
      data: normalizeToBridge(data),
    })) as { ok: boolean };
    return result ?? { ok: true };
  }

  async subscribe(sessionId: string): Promise<{ ok: boolean }> {
    if (this.unsubMap.has(sessionId)) {
      return { ok: true };
    }

    const emitter = new EventEmitter();
    emitter.on("session.event", (params: unknown) => {
      const event = params as BridgeSessionEvent;
      this.emit("sessionEvent", {
        sessionId: event.sessionId,
        command: event.command,
        data: normalizeFromBridge(event.data),
        isRequest: !!event.isRequest,
      } satisfies BridgeSessionEvent);
    });
    emitter.on("error", (err) => {
      this.logger.error({ err, sessionId }, "bridge subscriber error");
    });

    const unsub = await this.rpc.subscribe(
      "session.subscribe",
      { sessionId },
      emitter,
      "session.event",
    );
    this.unsubMap.set(sessionId, unsub);
    return { ok: true };
  }
}

class MockWebSessionBridge extends EventEmitter implements IWebSessionBridge {
  private readonly sessions = new Map<string, { username: string }>();

  constructor(private readonly logger: FastifyBaseLogger) {
    super();
  }

  async createSession(username: string, _password: string): Promise<BridgeCreateSessionResult> {
    const sessionId = makeId("sess");
    this.sessions.set(sessionId, { username });
    const userId = createHash("sha256").update(username).digest("hex").slice(0, 16);
    return {
      sessionId,
      userId,
      nickname: username,
    };
  }

  async closeSession(sessionId: string): Promise<{ ok: boolean }> {
    this.sessions.delete(sessionId);
    return { ok: true };
  }

  async subscribe(_sessionId: string): Promise<{ ok: boolean }> {
    return { ok: true };
  }

  async command(sessionId: string, command: string, data: unknown): Promise<{ ok: boolean }> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error("mock session not found");
    }

    this.logger.info({ sessionId, command }, "mock bridge command");

    if (command === "EnterRoom") {
      this.emit("sessionEvent", {
        sessionId,
        command: "Setup",
        data: [1, session.username, "anjiang", Date.now()],
        isRequest: false,
      } satisfies BridgeSessionEvent);
      this.emit("sessionEvent", {
        sessionId,
        command: "EnterRoom",
        data: [8, 30, { gameMode: "aaa_role_mode", roomName: "Web Room", disabledPack: [], disabledGenerals: [] }],
        isRequest: false,
      } satisfies BridgeSessionEvent);
      this.emit("sessionEvent", {
        sessionId,
        command: "AddPlayer",
        data: [1, session.username, "anjiang", true, 0],
        isRequest: false,
      } satisfies BridgeSessionEvent);
    }

    if (command === "StartGame") {
      this.emit("sessionEvent", {
        sessionId,
        command: "StartGame",
        data: [],
        isRequest: false,
      } satisfies BridgeSessionEvent);

      this.emit("sessionEvent", {
        sessionId,
        command: "PlayCard",
        data: [],
        isRequest: true,
      } satisfies BridgeSessionEvent);
    }

    if (command === "PushRequest" && typeof data === "string" && data.includes("surrender")) {
      this.emit("sessionEvent", {
        sessionId,
        command: "GameOver",
        data: "",
        isRequest: false,
      } satisfies BridgeSessionEvent);
    }

    return { ok: true };
  }

  async reply(sessionId: string, _data: unknown): Promise<{ ok: boolean }> {
    if (!this.sessions.has(sessionId)) {
      throw new Error("mock session not found");
    }
    this.emit("sessionEvent", {
      sessionId,
      command: "CancelRequest",
      data: null,
      isRequest: false,
    } satisfies BridgeSessionEvent);
    return { ok: true };
  }
}

export function createWebSessionBridge(config: GatewayConfig, logger: FastifyBaseLogger): IWebSessionBridge {
  if (config.bridgeMode === "socket") {
    return new SocketWebSessionBridge(config.bridgeSocketPath, logger);
  }
  return new MockWebSessionBridge(logger);
}
