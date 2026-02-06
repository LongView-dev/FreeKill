import { describe, expect, test } from "vitest";
import { WsTokenStore } from "../src/auth/wsTokenStore.js";

describe("ws token store", () => {
  test("token is one-time consumable", () => {
    const store = new WsTokenStore(60);
    const minted = store.mint("u1", "r1");
    expect(store.consume(minted.token)).toEqual({ userId: "u1", roomId: "r1" });
    expect(store.consume(minted.token)).toBeNull();
  });
});
