import { defineStore } from "pinia";
import { api } from "../services/api";
import type { RoomPhase } from "../types/gateway";

interface RoomState {
  roomId: string;
  webRoomId: string;
  roomCode: string;
  roomName: string;
  bridgeRoomName: string;
  mode: string;
  timeout: number;
  capacity: number;
  ownerId: string;
  phase: RoomPhase;
  realRoomId: number | null;
  players: string[];
  started: boolean;
}

export const useRoomStore = defineStore("room", {
  state: (): RoomState => ({
    roomId: "",
    webRoomId: "",
    roomCode: "",
    roomName: "",
    bridgeRoomName: "",
    mode: "aaa_role_mode",
    timeout: 30,
    capacity: 2,
    ownerId: "",
    phase: "waiting_owner",
    realRoomId: null,
    players: [],
    started: false,
  }),
  actions: {
    async createRoom(token: string, input: { mode: string; capacity: number; timeout: number; roomName?: string }) {
      const ret = await api.createPrivateRoom(token, input);
      this.roomId = ret.roomId;
      this.webRoomId = ret.roomId;
      this.roomCode = ret.roomCode;
      this.phase = ret.phase;
      this.capacity = ret.capacity;
      this.ownerId = ret.ownerId;
      this.roomName = ret.roomName ?? input.roomName ?? "";
      this.mode = input.mode;
      this.timeout = input.timeout;
      this.realRoomId = null;
      this.started = false;
      this.bridgeRoomName = `WebRoom-${ret.roomCode}`;
    },

    async joinRoom(token: string, roomCode: string) {
      const ret = await api.joinRoom(token, roomCode);
      this.roomId = ret.roomId;
      this.roomCode = roomCode;
      this.phase = ret.phase;
      this.realRoomId = ret.realRoomId;
    },

    async refreshRoom(token: string) {
      if (!this.roomId) return;
      const room = await api.getRoom(token, this.roomId);
      this.webRoomId = room.webRoomId;
      this.roomCode = room.roomCode;
      this.roomName = room.roomName ?? "";
      this.bridgeRoomName = room.bridgeRoomName;
      this.mode = room.mode;
      this.timeout = room.timeout;
      this.capacity = room.capacity;
      this.ownerId = room.ownerId;
      this.phase = room.phase;
      this.realRoomId = room.realRoomId;
      this.players = room.players;
      this.started = room.started;
    },

    async resolveRoom(token: string) {
      if (!this.roomId) throw new Error("roomId is empty");
      const ret = await api.resolveRoom(token, this.roomId);
      this.realRoomId = ret.realRoomId;
      this.phase = ret.phase;
      return ret;
    },

    async startRoom(token: string) {
      if (!this.roomId) throw new Error("roomId is empty");
      await api.startRoom(token, this.roomId);
      this.started = true;
    },
  },
});
