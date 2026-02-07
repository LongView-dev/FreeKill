import type { RoomRecord } from "../types.js";
import { makeId, makeRoomCode } from "../utils/random.js";

interface CreateRoomInput {
  ownerId: string;
  mode: string;
  capacity: number;
  timeout: number;
  roomName?: string;
}

export class RoomStore {
  private readonly byId = new Map<string, RoomRecord>();
  private readonly byCode = new Map<string, string>();

  createPrivateRoom(input: CreateRoomInput): RoomRecord {
    const roomId = makeId("room");
    let roomCode = makeRoomCode();
    while (this.byCode.has(roomCode)) {
      roomCode = makeRoomCode();
    }

    const bridgeRoomName = `WebRoom-${roomCode}`;

    const room: RoomRecord = {
      roomId,
      webRoomId: roomId,
      roomCode,
      phase: "waiting_owner",
      realRoomId: null,
      ownerId: input.ownerId,
      mode: input.mode,
      capacity: input.capacity,
      timeout: input.timeout,
      roomName: input.roomName,
      bridgeRoomName,
      started: false,
      players: [input.ownerId],
    };

    this.byId.set(roomId, room);
    this.byCode.set(roomCode, roomId);
    return room;
  }

  joinByCode(userId: string, roomCode: string): RoomRecord | null {
    const roomId = this.byCode.get(roomCode);
    if (!roomId) return null;
    const room = this.byId.get(roomId);
    if (!room) return null;
    if (!room.players.includes(userId)) {
      if (room.players.length >= room.capacity) return null;
      room.players.push(userId);
    }
    return room;
  }

  getRoom(roomId: string): RoomRecord | null {
    return this.byId.get(roomId) ?? null;
  }

  hasUserInRoom(roomId: string, userId: string): boolean {
    const room = this.byId.get(roomId);
    if (!room) return false;
    return room.players.includes(userId);
  }

  markStarted(roomId: string): boolean {
    const room = this.byId.get(roomId);
    if (!room) return false;
    room.started = true;
    room.phase = "started";
    return true;
  }

  bindRealRoomId(roomId: string, realRoomId: number): RoomRecord | null {
    const room = this.byId.get(roomId);
    if (!room) return null;
    room.realRoomId = realRoomId;
    room.phase = "ready";
    return room;
  }
}
