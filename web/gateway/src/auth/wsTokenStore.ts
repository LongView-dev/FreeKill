import { randomUUID } from "node:crypto";

interface WsTokenRecord {
  token: string;
  userId: string;
  roomId: string;
  expiresAt: number;
  used: boolean;
}

export class WsTokenStore {
  private readonly tokens = new Map<string, WsTokenRecord>();

  constructor(private readonly ttlSec: number) {}

  mint(userId: string, roomId: string): { token: string; expiresAt: number } {
    const token = randomUUID();
    const expiresAt = Date.now() + this.ttlSec * 1000;
    this.tokens.set(token, {
      token,
      userId,
      roomId,
      expiresAt,
      used: false,
    });
    return { token, expiresAt };
  }

  consume(token: string): { userId: string; roomId: string } | null {
    const rec = this.tokens.get(token);
    if (!rec) return null;
    if (rec.used) return null;
    if (rec.expiresAt < Date.now()) {
      this.tokens.delete(token);
      return null;
    }
    rec.used = true;
    return { userId: rec.userId, roomId: rec.roomId };
  }
}
