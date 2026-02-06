<template>
  <section class="card">
    <h2>登录</h2>
    <form class="form" @submit.prevent="submit">
      <label>
        用户名
        <input v-model="username" required />
      </label>
      <label>
        密码
        <input v-model="password" type="password" required />
      </label>
      <button :disabled="loading" type="submit">{{ loading ? '登录中...' : '登录' }}</button>
      <p v-if="error" class="error">{{ error }}</p>
    </form>
  </section>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth";

const router = useRouter();
const auth = useAuthStore();

const username = ref("player1");
const password = ref("123456");
const loading = ref(false);
const error = ref("");

async function submit() {
  loading.value = true;
  error.value = "";
  try {
    await auth.login(username.value, password.value);
    await router.push("/room");
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.card {
  max-width: 480px;
  margin: 32px auto;
  padding: 18px;
  border: 1px solid rgba(233, 237, 247, 0.16);
  border-radius: 12px;
  background: rgba(12, 18, 30, 0.72);
}

.form {
  display: grid;
  gap: 12px;
}

label {
  display: grid;
  gap: 6px;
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

.error {
  color: #ffb8b8;
  margin: 0;
}
</style>
