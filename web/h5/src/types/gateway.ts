export interface LoginResponse {
  accessToken: string;
  userId: string;
  nickname: string;
}

export interface CreatePrivateRoomResponse {
  roomId: string;
  roomCode: string;
}

export interface JoinRoomResponse {
  roomId: string;
}

export interface WsTokenResponse {
  wsToken: string;
  expiresAt: number;
}

export interface RoomSnapshot {
  roomId: string;
  ownerId: string;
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
