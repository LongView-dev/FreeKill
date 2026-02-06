import { defineStore } from "pinia";
import { api } from "../services/api";

interface RoomState {
  roomId: string;
  roomCode: string;
  ownerId: string;
  players: string[];
  started: boolean;
}

export const useRoomStore = defineStore("room", {
  state: (): RoomState => ({
    roomId: "",
    roomCode: "",
    ownerId: "",
    players: [],
    started: false,
  }),
  actions: {
    async createRoom(token: string, input: { mode: string; capacity: number; timeout: number; roomName?: string }) {
      const ret = await api.createPrivateRoom(token, input);
      this.roomId = ret.roomId;
      this.roomCode = ret.roomCode;
    },

    async joinRoom(token: string, roomCode: string) {
      const ret = await api.joinRoom(token, roomCode);
      this.roomId = ret.roomId;
      this.roomCode = roomCode;
    },

    async refreshRoom(token: string) {
      if (!this.roomId) return;
      const room = await api.getRoom(token, this.roomId);
      this.ownerId = room.ownerId;
      this.players = room.players;
      this.started = room.started;
    },

    async startRoom(token: string) {
      if (!this.roomId) throw new Error("roomId is empty");
      await api.startRoom(token, this.roomId);
      this.started = true;
    },
  },
});
