<template>
  <div class="wrap">
    <section class="toolbar">
      <div class="left">
        <div><b>Room:</b> {{ room.roomId || '-' }}</div>
        <div><b>WS:</b> {{ game.wsState }} <span v-if="game.wsReason">({{ game.wsReason }})</span></div>
      </div>
      <div class="actions">
        <button @click="connect">连接</button>
        <button @click="disconnect">断开</button>
        <button @click="heartbeat">心跳</button>
        <button @click="enterRoomCommand">发送 EnterRoom</button>
        <button @click="startGameCommand">发送 StartGame</button>
        <button @click="surrender">投降</button>
      </div>
    </section>

    <section class="grid">
      <RequestPanel :request="game.currentRequest" @reply="sendReply" />
      <EventFeed :events="game.events" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from "vue";
import { useRouter } from "vue-router";
import RequestPanel from "../components/RequestPanel.vue";
import EventFeed from "../components/EventFeed.vue";
import { useAuthStore } from "../stores/auth";
import { useRoomStore } from "../stores/room";
import { useGameStore } from "../stores/game";

const router = useRouter();
const auth = useAuthStore();
const room = useRoomStore();
const game = useGameStore();

let heartbeatTimer: number | null = null;
let roomCommandSent = false;

onMounted(async () => {
  if (!auth.isAuthed) {
    await router.replace("/login");
    return;
  }
  if (!room.roomId) {
    await router.replace("/room");
    return;
  }

  await connect();
  heartbeatTimer = window.setInterval(() => {
    game.heartbeat();
  }, 10_000);
});

onBeforeUnmount(() => {
  if (heartbeatTimer) {
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  game.disconnect();
});

watch(
  () => game.wsState,
  async (state) => {
    if (state === "connected" && !roomCommandSent) {
      roomCommandSent = true;
      await room.refreshRoom(auth.accessToken);
      if (room.ownerId === auth.userId) {
        createRoomCommand();
        return;
      }

      if (room.realRoomId !== null) {
        enterRoomCommand();
        return;
      }

      game.wsReason = "等待房主创建真实房间";
    }
  },
);

async function connect() {
  await game.connect(auth.accessToken, room.roomId);
}

function disconnect() {
  game.disconnect();
  roomCommandSent = false;
}

function heartbeat() {
  game.heartbeat();
}

function sendReply(payload: unknown) {
  game.sendReply(payload);
}

function createRoomCommand() {
  const roomPayload = [
    room.bridgeRoomName || `WebRoom-${room.roomCode}`,
    room.capacity,
    room.timeout,
    {
      gameMode: room.mode,
      roomName: room.bridgeRoomName || `WebRoom-${room.roomCode}`,
      password: "",
      disabledPack: [],
      disabledGenerals: [],
    },
  ];
  game.sendCommand("CreateRoom", roomPayload);
}

function enterRoomCommand() {
  if (room.realRoomId === null) {
    game.wsReason = "真实房间ID为空，无法 EnterRoom";
    return;
  }
  game.sendCommand("EnterRoom", [room.realRoomId, ""]);
}

function startGameCommand() {
  game.sendCommand("StartGame", "");
}

function surrender() {
  game.sendCommand("PushRequest", "surrender,true");
}
</script>

<style scoped>
.wrap {
  display: grid;
  gap: 12px;
}

.toolbar {
  border: 1px solid rgba(233, 237, 247, 0.16);
  border-radius: 12px;
  background: rgba(12, 18, 30, 0.72);
  padding: 12px;
  display: flex;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.left {
  display: grid;
  gap: 4px;
}

.actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

button {
  border: 1px solid rgba(233, 237, 247, 0.22);
  border-radius: 8px;
  background: rgba(8, 12, 20, 0.85);
  color: #e9edf7;
  padding: 8px 10px;
}

.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

@media (max-width: 960px) {
  .grid {
    grid-template-columns: 1fr;
  }
}
</style>
