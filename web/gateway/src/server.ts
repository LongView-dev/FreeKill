import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { z } from "zod";
import { AuthStore } from "./auth/authStore.js";
import { WsTokenStore } from "./auth/wsTokenStore.js";
import { createWebSessionBridge } from "./bridge/webSessionBridge.js";
import { loadConfig, type GatewayConfig } from "./config.js";
import { loadCommandContract } from "./contracts/commandContract.js";
import { BridgeRoomResolver } from "./rooms/bridgeRoomResolver.js";
import { RoomStore } from "./rooms/roomStore.js";
import { SessionHub } from "./ws/sessionHub.js";

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const createRoomSchema = z.object({
  mode: z.string().min(1),
  capacity: z.number().int().min(2).max(12),
  timeout: z.number().int().min(5).max(300),
  roomName: z.string().min(1).max(64).optional(),
});

const joinRoomSchema = z.object({
  roomCode: z.string().min(4).max(12),
});

const resolveRoomSchema = z.object({
  roomId: z.string().min(1),
});

const wsTokenSchema = z.object({
  roomId: z.string().min(1),
});

function getBearer(req: FastifyRequest): string | null {
  const auth = req.headers.authorization;
  if (!auth) return null;
  const [scheme, token] = auth.split(" ");
  if (scheme !== "Bearer" || !token) return null;
  return token;
}

interface Runtime {
  authStore: AuthStore;
  roomStore: RoomStore;
  wsTokenStore: WsTokenStore;
  sessionHub: SessionHub;
}

function requireAuth(req: FastifyRequest, reply: FastifyReply, rt: Runtime) {
  const token = getBearer(req);
  if (!token) {
    reply.code(401).send({ error: "missing bearer token" });
    return null;
  }

  const user = rt.authStore.verifyAccessToken(token);
  if (!user) {
    reply.code(401).send({ error: "invalid access token" });
    return null;
  }
  return user;
}

export function buildServer(config: GatewayConfig = loadConfig()) {
  const app = Fastify({ logger: true });

  const commandContract = loadCommandContract();
  const authStore = new AuthStore(config.jwtSecret);
  const roomStore = new RoomStore();
  const wsTokenStore = new WsTokenStore(config.wsTokenTtlSec);
  const bridge = createWebSessionBridge(config, app.log);
  const sessionHub = new SessionHub({
    bridge,
    authStore,
    wsTokenStore,
    roomStore,
    contract: commandContract,
    logger: app.log,
  });
  const roomResolver = new BridgeRoomResolver(bridge, app.log);

  const rt: Runtime = {
    authStore,
    roomStore,
    wsTokenStore,
    sessionHub,
  };

  app.server.on("upgrade", (request, socket, head) => {
    const requestUrl = request.url ?? "/";
    const url = new URL(requestUrl, `http://${request.headers.host ?? "localhost"}`);
    if (url.pathname !== "/ws/game") {
      socket.destroy();
      return;
    }

    void sessionHub.handleUpgrade(request, socket, head).catch((err) => {
      app.log.error({ err }, "ws upgrade failed");
      socket.destroy();
    });
  });

  app.get("/healthz", async () => ({ ok: true }));

  app.post("/api/auth/login", async (req, reply) => {
    const body = loginSchema.parse(req.body);

    const bridgeSession = await bridge.createSession(body.username, body.password);
    await bridge.closeSession(bridgeSession.sessionId);

    const userId = bridgeSession.userId ?? body.username;
    const nickname = bridgeSession.nickname ?? body.username;
    const user = authStore.upsertUser({
      userId,
      username: body.username,
      nickname,
      password: body.password,
    });

    const accessToken = authStore.issueAccessToken(user.userId);
    return {
      accessToken,
      userId: user.userId,
      nickname: user.nickname,
    };
  });

  app.post("/api/rooms/private", async (req, reply) => {
    const user = requireAuth(req, reply, rt);
    if (!user) return;

    const body = createRoomSchema.parse(req.body);
    const room = roomStore.createPrivateRoom({
      ownerId: user.userId,
      mode: body.mode,
      capacity: body.capacity,
      timeout: body.timeout,
      roomName: body.roomName,
    });

    return {
      roomId: room.roomId,
      roomCode: room.roomCode,
      phase: room.phase,
      capacity: room.capacity,
      ownerId: room.ownerId,
      roomName: room.roomName,
    };
  });

  app.post("/api/rooms/join", async (req, reply) => {
    const user = requireAuth(req, reply, rt);
    if (!user) return;

    const body = joinRoomSchema.parse(req.body);
    const room = roomStore.joinByCode(user.userId, body.roomCode);
    if (!room) {
      reply.code(404).send({ error: "room not found or full" });
      return;
    }

    if (room.realRoomId === null) {
      const ownerCreds = authStore.getCredentials(room.ownerId);
      if (ownerCreds) {
        const resolved = await roomResolver.resolveRealRoomId(ownerCreds, room.bridgeRoomName);
        if (resolved !== null) {
          roomStore.bindRealRoomId(room.roomId, resolved);
        }
      }
    }

    return {
      roomId: room.roomId,
      realRoomId: room.realRoomId,
      phase: room.phase,
    };
  });

  app.post("/api/rooms/:roomId/resolve", async (req, reply) => {
    const user = requireAuth(req, reply, rt);
    if (!user) return;

    const params = resolveRoomSchema.parse(req.params);
    const room = roomStore.getRoom(params.roomId);
    if (!room) {
      reply.code(404).send({ error: "room not found" });
      return;
    }

    if (room.ownerId !== user.userId) {
      reply.code(403).send({ error: "only owner can resolve room" });
      return;
    }

    const ownerCreds = authStore.getCredentials(room.ownerId);
    if (!ownerCreds) {
      reply.code(400).send({ error: "owner credentials not found" });
      return;
    }

    const resolved = await roomResolver.resolveRealRoomId(ownerCreds, room.bridgeRoomName);
    if (resolved === null) {
      reply.code(409).send({ error: "owner has not created bridge room yet" });
      return;
    }

    const updated = roomStore.bindRealRoomId(room.roomId, resolved);
    return {
      roomId: updated?.roomId ?? room.roomId,
      realRoomId: updated?.realRoomId ?? resolved,
      phase: updated?.phase ?? "ready",
    };
  });

  app.post("/api/session/ws-token", async (req, reply) => {
    const user = requireAuth(req, reply, rt);
    if (!user) return;

    const body = wsTokenSchema.parse(req.body);
    if (!roomStore.hasUserInRoom(body.roomId, user.userId)) {
      reply.code(403).send({ error: "user not in room" });
      return;
    }

    const token = wsTokenStore.mint(user.userId, body.roomId);
    return {
      wsToken: token.token,
      expiresAt: token.expiresAt,
    };
  });

  app.get("/api/rooms/:roomId", async (req, reply) => {
    const user = requireAuth(req, reply, rt);
    if (!user) return;

    const params = z.object({ roomId: z.string() }).parse(req.params);
    const room = roomStore.getRoom(params.roomId);
    if (!room) {
      reply.code(404).send({ error: "room not found" });
      return;
    }

    if (!room.players.includes(user.userId)) {
      reply.code(403).send({ error: "forbidden" });
      return;
    }

    return {
      roomId: room.roomId,
      webRoomId: room.webRoomId,
      ownerId: room.ownerId,
      roomCode: room.roomCode,
      roomName: room.roomName,
      bridgeRoomName: room.bridgeRoomName,
      phase: room.phase,
      realRoomId: room.realRoomId,
      mode: room.mode,
      capacity: room.capacity,
      timeout: room.timeout,
      players: room.players,
      started: room.started,
    };
  });

  app.post("/api/rooms/:roomId/start", async (req, reply) => {
    const user = requireAuth(req, reply, rt);
    if (!user) return;

    const params = z.object({ roomId: z.string() }).parse(req.params);
    const room = roomStore.getRoom(params.roomId);
    if (!room) {
      reply.code(404).send({ error: "room not found" });
      return;
    }

    if (room.ownerId !== user.userId) {
      reply.code(403).send({ error: "only owner can start" });
      return;
    }

    roomStore.markStarted(room.roomId);

    try {
      await sessionHub.commandForUser(user.userId, "StartGame", "");
    } catch (err) {
      app.log.warn({ err }, "failed to send StartGame to bridge session");
    }

    return { ok: true };
  });

  return app;
}
