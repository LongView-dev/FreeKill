import { EventEmitter } from "node:events";
import { describe, expect, test } from "vitest";
import type { BridgeCreateSessionResult, IWebSessionBridge } from "../src/bridge/types.js";
import { BridgeRoomResolver } from "../src/rooms/bridgeRoomResolver.js";

class MockBridge extends EventEmitter implements IWebSessionBridge {
  private readonly createdSessionId = "sess_test";
  private closed = false;

  constructor(private readonly roomList: unknown) {
    super();
  }

  isClosed() {
    return this.closed;
  }

  async createSession(_username: string, _password: string): Promise<BridgeCreateSessionResult> {
    return {
      sessionId: this.createdSessionId,
      userId: "1",
      nickname: "tester",
    };
  }

  async closeSession(_sessionId: string): Promise<{ ok: boolean }> {
    this.closed = true;
    return { ok: true };
  }

  async command(sessionId: string, command: string, _data: unknown): Promise<{ ok: boolean }> {
    if (command === "RefreshRoomList") {
      setImmediate(() => {
        this.emit("sessionEvent", {
          sessionId,
          command: "UpdateRoomList",
          data: this.roomList,
          isRequest: false,
        });
      });
    }
    return { ok: true };
  }

  async reply(_sessionId: string, _data: unknown): Promise<{ ok: boolean }> {
    return { ok: true };
  }

  async subscribe(_sessionId: string): Promise<{ ok: boolean }> {
    return { ok: true };
  }
}

const logger = {
  warn: () => undefined,
} as any;

describe("bridge room resolver", () => {
  test("resolves real room id from UpdateRoomList", async () => {
    const bridge = new MockBridge([
      [15, "WebRoom-ABC123", "aaa_role_mode", 1, 2, false, false],
      [16, "Other Room", "aaa_role_mode", 1, 2, false, false],
    ]);

    const resolver = new BridgeRoomResolver(bridge, logger, { timeoutMs: 1000 });
    const roomId = await resolver.resolveRealRoomId(
      { username: "owner", password: "123456" },
      "WebRoom-ABC123",
    );

    expect(roomId).toBe(15);
    expect(bridge.isClosed()).toBe(true);
  });

  test("returns null when room not found", async () => {
    const bridge = new MockBridge([
      [18, "No Match", "aaa_role_mode", 1, 2, false, false],
    ]);

    const resolver = new BridgeRoomResolver(bridge, logger, { timeoutMs: 200 });
    const roomId = await resolver.resolveRealRoomId(
      { username: "owner", password: "123456" },
      "WebRoom-XYZ789",
    );

    expect(roomId).toBeNull();
    expect(bridge.isClosed()).toBe(true);
  });
});

