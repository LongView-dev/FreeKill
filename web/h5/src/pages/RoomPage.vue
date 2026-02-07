<template>
  <div class="layout">
    <section class="card">
      <h2>创建私有房</h2>
      <form class="form" @submit.prevent="createRoom">
        <label>
          模式
          <input v-model="mode" />
        </label>
        <label>
          房间名
          <input v-model="roomName" />
        </label>
        <div class="row">
          <label>
            人数上限
            <input v-model.number="capacity" type="number" min="2" max="12" />
          </label>
          <label>
            超时(秒)
            <input v-model.number="timeout" type="number" min="5" max="300" />
          </label>
        </div>
        <button :disabled="loading" type="submit">创建</button>
      </form>
    </section>

    <section class="card">
      <h2>加入私有房</h2>
      <form class="form" @submit.prevent="joinRoom">
        <label>
          邀请码
          <input v-model="joinCode" maxlength="12" />
        </label>
        <button :disabled="loading" type="submit">加入</button>
      </form>
    </section>

    <section class="card">
      <h2>房间状态</h2>
      <div v-if="!room.roomId">未进入房间</div>
      <div v-else class="status">
        <div><b>Room ID:</b> {{ room.roomId }}</div>
        <div><b>邀请码:</b> {{ room.roomCode }}</div>
        <div><b>桥接房名:</b> {{ room.bridgeRoomName || '-' }}</div>
        <div><b>真实房间ID:</b> {{ room.realRoomId ?? '-' }}</div>
        <div><b>阶段:</b> {{ room.phase }}</div>
        <div><b>模式:</b> {{ room.mode }}</div>
        <div><b>容量:</b> {{ room.capacity }}</div>
        <div><b>Owner:</b> {{ room.ownerId }}</div>
        <div><b>Players:</b> {{ room.players.join(', ') }}</div>
        <div><b>Started:</b> {{ room.started ? 'Yes' : 'No' }}</div>
        <div class="actions">
          <button @click="refreshRoom">刷新房间</button>
          <button :disabled="room.ownerId !== auth.userId" @click="resolveRoom">解析真实房间</button>
          <button @click="enterGame">进入对局页</button>
          <button :disabled="room.ownerId !== auth.userId" @click="startRoom">房主开局</button>
        </div>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth";
import { useRoomStore } from "../stores/room";

const router = useRouter();
const auth = useAuthStore();
const room = useRoomStore();

const mode = ref("aaa_role_mode");
const roomName = ref("Web Private Room");
const capacity = ref(2);
const timeout = ref(30);
const joinCode = ref("");
const loading = ref(false);
const error = ref("");

onMounted(async () => {
  if (!auth.isAuthed) {
    await router.replace("/login");
    return;
  }
  if (room.roomId) {
    await refreshRoom();
  }
});

async function createRoom() {
  loading.value = true;
  error.value = "";
  try {
    await room.createRoom(auth.accessToken, {
      mode: mode.value,
      capacity: capacity.value,
      timeout: timeout.value,
      roomName: roomName.value,
    });
    await room.refreshRoom(auth.accessToken);
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    loading.value = false;
  }
}

async function joinRoom() {
  loading.value = true;
  error.value = "";
  try {
    await room.joinRoom(auth.accessToken, joinCode.value.trim());
    await room.refreshRoom(auth.accessToken);
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    loading.value = false;
  }
}

async function refreshRoom() {
  error.value = "";
  try {
    await room.refreshRoom(auth.accessToken);
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
}

async function startRoom() {
  error.value = "";
  try {
    await room.startRoom(auth.accessToken);
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
}

async function resolveRoom() {
  error.value = "";
  try {
    await room.resolveRoom(auth.accessToken);
    await room.refreshRoom(auth.accessToken);
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
}

async function enterGame() {
  await router.push("/game");
}
</script>

<style scoped>
.layout {
  display: grid;
  gap: 12px;
}

.card {
  border: 1px solid rgba(233, 237, 247, 0.16);
  border-radius: 12px;
  background: rgba(12, 18, 30, 0.72);
  padding: 14px;
}

.form {
  display: grid;
  gap: 10px;
}

.row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

label {
  display: grid;
  gap: 4px;
  font-size: 14px;
}

input,
button {
  border: 1px solid rgba(233, 237, 247, 0.22);
  border-radius: 8px;
  background: rgba(8, 12, 20, 0.85);
  color: #e9edf7;
  padding: 10px;
}

.status {
  display: grid;
  gap: 8px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.error {
  color: #ffb8b8;
}

@media (max-width: 600px) {
  .row {
    grid-template-columns: 1fr;
  }
}
</style>
