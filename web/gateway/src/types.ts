export interface AuthedUser {
  userId: string;
  username: string;
  nickname: string;
}

export type RoomPhase = "waiting_owner" | "ready" | "started";

export interface RoomRecord {
  roomId: string;
  webRoomId: string;
  roomCode: string;
  phase: RoomPhase;
  realRoomId: number | null;
  ownerId: string;
  mode: string;
  capacity: number;
  timeout: number;
  roomName?: string;
  bridgeRoomName: string;
  started: boolean;
  players: string[];
}
