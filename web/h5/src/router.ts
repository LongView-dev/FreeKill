import { createRouter, createWebHistory } from "vue-router";
import LoginPage from "./pages/LoginPage.vue";
import RoomPage from "./pages/RoomPage.vue";
import GamePage from "./pages/GamePage.vue";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/login" },
    { path: "/login", component: LoginPage },
    { path: "/room", component: RoomPage },
    { path: "/game", component: GamePage },
  ],
});
