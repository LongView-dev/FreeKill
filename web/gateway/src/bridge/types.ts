import { EventEmitter } from "node:events";

export interface BridgeSessionEvent {
  sessionId: string;
  command: string;
  data: unknown;
  isRequest: boolean;
}

export interface BridgeCreateSessionResult {
  sessionId: string;
  userId?: string;
  nickname?: string;
}

export interface IWebSessionBridge extends EventEmitter {
  createSession(username: string, password: string): Promise<BridgeCreateSessionResult>;
  closeSession(sessionId: string): Promise<{ ok: boolean }>;
  command(sessionId: string, command: string, data: unknown): Promise<{ ok: boolean }>;
  reply(sessionId: string, data: unknown): Promise<{ ok: boolean }>;
  subscribe(sessionId: string): Promise<{ ok: boolean }>;
}
