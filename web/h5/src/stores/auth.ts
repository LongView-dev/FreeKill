import { defineStore } from "pinia";
import { api } from "../services/api";

const STORAGE_KEY = "freekill-web-auth";

interface AuthState {
  accessToken: string;
  userId: string;
  nickname: string;
}

function loadInitial(): AuthState {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return { accessToken: "", userId: "", nickname: "" };
  }
  try {
    return JSON.parse(raw) as AuthState;
  } catch {
    return { accessToken: "", userId: "", nickname: "" };
  }
}

export const useAuthStore = defineStore("auth", {
  state: (): AuthState => loadInitial(),
  getters: {
    isAuthed: (state) => state.accessToken.length > 0,
  },
  actions: {
    async login(username: string, password: string) {
      const ret = await api.login(username, password);
      this.accessToken = ret.accessToken;
      this.userId = ret.userId;
      this.nickname = ret.nickname;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        accessToken: this.accessToken,
        userId: this.userId,
        nickname: this.nickname,
      }));
    },
    logout() {
      this.accessToken = "";
      this.userId = "";
      this.nickname = "";
      localStorage.removeItem(STORAGE_KEY);
    },
  },
});
