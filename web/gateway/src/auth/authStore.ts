import jwt from "jsonwebtoken";
import type { AuthedUser } from "../types.js";

interface UserProfile extends AuthedUser {
  password: string;
}

interface AccessClaims {
  userId: string;
}

export class AuthStore {
  private readonly users = new Map<string, UserProfile>();

  constructor(private readonly secret: string) {}

  upsertUser(user: { userId: string; username: string; nickname: string; password: string }): AuthedUser {
    const profile: UserProfile = {
      userId: user.userId,
      username: user.username,
      nickname: user.nickname,
      password: user.password,
    };
    this.users.set(profile.userId, profile);
    return {
      userId: profile.userId,
      username: profile.username,
      nickname: profile.nickname,
    };
  }

  issueAccessToken(userId: string): string {
    return jwt.sign({ userId } satisfies AccessClaims, this.secret, { expiresIn: "2h" });
  }

  verifyAccessToken(token: string): AuthedUser | null {
    try {
      const claims = jwt.verify(token, this.secret) as AccessClaims;
      return this.getUser(claims.userId);
    } catch {
      return null;
    }
  }

  getUser(userId: string): AuthedUser | null {
    const user = this.users.get(userId);
    if (!user) return null;
    return {
      userId: user.userId,
      username: user.username,
      nickname: user.nickname,
    };
  }

  getCredentials(userId: string): { username: string; password: string } | null {
    const user = this.users.get(userId);
    if (!user) return null;
    return {
      username: user.username,
      password: user.password,
    };
  }
}
