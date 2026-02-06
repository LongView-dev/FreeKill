import { defineStore } from "pinia";
import { api, makeWsUrl } from "../services/api";
import { GameWsClient } from "../services/wsClient";
import { RequestController } from "../services/requestController";
import type { ActiveRequest } from "../types/gateway";

interface NotifyEvent {
  seq: number;
  command: string;
  data: unknown;
  isRequest: boolean;
}

interface GameState {
  wsState: "idle" | "connected" | "reconnecting" | "closed";
  wsReason: string;
  events: NotifyEvent[];
  currentRequest: ActiveRequest | null;
  wsClient: GameWsClient | null;
}

export const useGameStore = defineStore("game", {
  state: (): GameState => ({
    wsState: "idle",
    wsReason: "",
    events: [],
    currentRequest: null,
    wsClient: null,
  }),

  actions: {
    async connect(token: string, roomId: string) {
      this.disconnect();
      const reqController = new RequestController();

      const wsClient = new GameWsClient(
        async () => {
          const wsToken = await api.createWsToken(token, roomId);
          return wsToken.wsToken;
        },
        makeWsUrl,
        {
          onNotify: (msg) => {
            this.events.unshift({
              seq: msg.seq,
              command: msg.command,
              data: msg.data,
              isRequest: msg.isRequest,
            });
            this.currentRequest = reqController.handleNotify(msg.command, msg.data, msg.isRequest);
            if (this.events.length > 200) {
              this.events = this.events.slice(0, 200);
            }
          },
          onState: (msg) => {
            this.wsState = msg.state === "connected" ? "connected" : msg.state;
            this.wsReason = msg.reason ?? "";
          },
          onError: (msg) => {
            this.wsReason = `${msg.code}: ${msg.message}`;
          },
        },
      );

      this.wsClient = wsClient;
      await wsClient.connect();
    },

    disconnect() {
      if (this.wsClient) {
        this.wsClient.disconnect();
        this.wsClient = null;
      }
      this.wsState = "idle";
      this.wsReason = "";
      this.currentRequest = null;
    },

    sendCommand(command: string, data: unknown) {
      if (!this.wsClient) return false;
      return this.wsClient.send({ op: "room.command", command, data });
    },

    sendReply(data: unknown) {
      if (!this.wsClient) return false;
      return this.wsClient.send({ op: "room.reply", data });
    },

    heartbeat() {
      if (!this.wsClient) return false;
      return this.wsClient.send({ op: "heartbeat", ts: Date.now() });
    },

    clearRequest() {
      this.currentRequest = null;
    },
  },
});
