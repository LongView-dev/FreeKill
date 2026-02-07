import type {
  CreatePrivateRoomResponse,
  JoinRoomResponse,
  LoginResponse,
  RoomSnapshot,
  WsTokenResponse,
  RoomPhase,
} from "../types/gateway";

const configuredApiBase = import.meta.env.VITE_API_BASE;
const API_BASE = configuredApiBase && configuredApiBase.length > 0
  ? configuredApiBase
  : window.location.origin;

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  token?: string;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }

  return (await res.json()) as T;
}

export const api = {
  login(username: string, password: string) {
    return request<LoginResponse>("/api/auth/login", {
      method: "POST",
      body: { username, password },
    });
  },

  createPrivateRoom(token: string, input: { mode: string; capacity: number; timeout: number; roomName?: string }) {
    return request<CreatePrivateRoomResponse>("/api/rooms/private", {
      method: "POST",
      body: input,
      token,
    });
  },

  joinRoom(token: string, roomCode: string) {
    return request<JoinRoomResponse>("/api/rooms/join", {
      method: "POST",
      body: { roomCode },
      token,
    });
  },

  createWsToken(token: string, roomId: string) {
    return request<WsTokenResponse>("/api/session/ws-token", {
      method: "POST",
      body: { roomId },
      token,
    });
  },

  getRoom(token: string, roomId: string) {
    return request<RoomSnapshot>(`/api/rooms/${roomId}`, {
      token,
    });
  },

  resolveRoom(token: string, roomId: string) {
    return request<{ roomId: string; realRoomId: number | null; phase: RoomPhase }>(`/api/rooms/${roomId}/resolve`, {
      method: "POST",
      token,
    });
  },

  startRoom(token: string, roomId: string) {
    return request<{ ok: true }>(`/api/rooms/${roomId}/start`, {
      method: "POST",
      token,
    });
  },
};

export function makeWsUrl(wsToken: string): string {
  const httpUrl = new URL(API_BASE);
  const wsProto = httpUrl.protocol === "https:" ? "wss:" : "ws:";
  return `${wsProto}//${httpUrl.host}/ws/game?token=${encodeURIComponent(wsToken)}`;
}
