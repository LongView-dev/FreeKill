export interface AuthedUser {
  userId: string;
  username: string;
  nickname: string;
}

export interface RoomRecord {
  roomId: string;
  roomCode: string;
  ownerId: string;
  mode: string;
  capacity: number;
  timeout: number;
  roomName?: string;
  started: boolean;
  players: string[];
}
