import type { FastifyBaseLogger } from "fastify";
import type { BridgeSessionEvent, IWebSessionBridge } from "../bridge/types.js";

export interface BridgeCredentials {
  username: string;
  password: string;
}

interface ResolverOptions {
  timeoutMs?: number;
}

export class BridgeRoomResolver {
  private readonly timeoutMs: number;

  constructor(
    private readonly bridge: IWebSessionBridge,
    private readonly logger: FastifyBaseLogger,
    options: ResolverOptions = {},
  ) {
    this.timeoutMs = options.timeoutMs ?? 3000;
  }

  async resolveRealRoomId(creds: BridgeCredentials, bridgeRoomName: string): Promise<number | null> {
    const session = await this.bridge.createSession(creds.username, creds.password);
    const sessionId = session.sessionId;

    let onEvent: ((event: BridgeSessionEvent) => void) | null = null;

    try {
      await this.bridge.subscribe(sessionId);

      const roomIdPromise = new Promise<number | null>((resolve) => {
        const timer = setTimeout(() => {
          cleanup();
          resolve(null);
        }, this.timeoutMs);

        const cleanup = () => {
          clearTimeout(timer);
          if (onEvent) {
            this.bridge.off("sessionEvent", onEvent);
            onEvent = null;
          }
        };

        onEvent = (event) => {
          if (event.sessionId !== sessionId || event.command !== "UpdateRoomList") {
            return;
          }

          const parsedRoomId = parseRoomList(event.data, bridgeRoomName);
          if (parsedRoomId !== null) {
            cleanup();
            resolve(parsedRoomId);
          }
        };

        this.bridge.on("sessionEvent", onEvent);
      });

      await this.bridge.command(sessionId, "RefreshRoomList", "");
      return await roomIdPromise;
    } catch (err) {
      this.logger.warn({ err, bridgeRoomName }, "failed to resolve real room id");
      return null;
    } finally {
      if (onEvent) {
        this.bridge.off("sessionEvent", onEvent);
      }
      await this.bridge.closeSession(sessionId).catch((err) => {
        this.logger.warn({ err, sessionId }, "failed to close resolver session");
      });
    }
  }
}

function parseRoomList(data: unknown, bridgeRoomName: string): number | null {
  if (!Array.isArray(data)) {
    return null;
  }

  for (const rawRoom of data) {
    if (!Array.isArray(rawRoom) || rawRoom.length < 2) {
      continue;
    }

    const roomId = rawRoom[0];
    const roomName = rawRoom[1];
    if (roomName !== bridgeRoomName) {
      continue;
    }

    const parsedRoomId = Number(roomId);
    if (Number.isInteger(parsedRoomId) && parsedRoomId > 0) {
      return parsedRoomId;
    }
  }

  return null;
}

