import { describe, expect, test } from "vitest";
import { RoomStore } from "../src/rooms/roomStore.js";

describe("room store", () => {
  test("join respects capacity", () => {
    const store = new RoomStore();
    const room = store.createPrivateRoom({
      ownerId: "owner",
      mode: "aaa_role_mode",
      capacity: 2,
      timeout: 30,
      roomName: "R1",
    });

    expect(store.joinByCode("p2", room.roomCode)).not.toBeNull();
    expect(store.joinByCode("p3", room.roomCode)).toBeNull();
  });

  test("bindRealRoomId switches phase to ready", () => {
    const store = new RoomStore();
    const room = store.createPrivateRoom({
      ownerId: "owner",
      mode: "aaa_role_mode",
      capacity: 2,
      timeout: 30,
      roomName: "R2",
    });

    expect(room.realRoomId).toBeNull();
    expect(room.phase).toBe("waiting_owner");

    const updated = store.bindRealRoomId(room.roomId, 99);
    expect(updated?.realRoomId).toBe(99);
    expect(updated?.phase).toBe("ready");
  });
});

