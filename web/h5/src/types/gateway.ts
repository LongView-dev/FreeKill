export interface LoginResponse {
  accessToken: string;
  userId: string;
  nickname: string;
}

export type RoomPhase = "waiting_owner" | "ready" | "started";

export interface CreatePrivateRoomResponse {
  roomId: string;
  roomCode: string;
  phase: RoomPhase;
  capacity: number;
  ownerId: string;
  roomName?: string;
}

export interface JoinRoomResponse {
  roomId: string;
  realRoomId: number | null;
  phase: RoomPhase;
}

export interface WsTokenResponse {
  wsToken: string;
  expiresAt: number;
}

export interface RoomSnapshot {
  roomId: string;
  webRoomId: string;
  ownerId: string;
  roomCode: string;
  roomName?: string;
  bridgeRoomName: string;
  phase: RoomPhase;
  realRoomId: number | null;
  mode: string;
  capacity: number;
  timeout: number;
  players: string[];
  started: boolean;
}

export type WsClientMessage =
  | { op: "room.command"; command: string; data: unknown }
  | { op: "room.reply"; data: unknown }
  | { op: "heartbeat"; ts: number };

export type WsServerMessage =
  | { op: "room.notify"; command: string; data: unknown; isRequest: boolean; seq: number }
  | { op: "room.state"; state: "connected" | "reconnecting" | "closed"; reason?: string }
  | { op: "error"; code: string; message: string };

export interface ActiveRequest {
  command: string;
  data: unknown;
  isRequest: boolean;
  startedAt: number;
}
