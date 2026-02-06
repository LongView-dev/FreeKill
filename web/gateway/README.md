# FreeKill Web Gateway

Node.js Fastify service that exposes:

- REST API for auth/private rooms/ws tokens
- WebSocket endpoint `/ws/game`
- Unix socket JSON-RPC bridge adapter (`session.*` methods)

## Run

```bash
npm install
npm run dev
```

## Env

See `.env.example`.

- `BRIDGE_MODE=mock` for local development without C++ bridge.
- `BRIDGE_MODE=socket` for real integration with main server.

## API

- `POST /api/auth/login`
- `POST /api/rooms/private`
- `POST /api/rooms/join`
- `POST /api/session/ws-token`
- `GET /api/rooms/:roomId`
- `POST /api/rooms/:roomId/start`

## WS protocol

Client -> server:

- `{ op: "room.command", command, data }`
- `{ op: "room.reply", data }`
- `{ op: "heartbeat", ts }`

Server -> client:

- `{ op: "room.notify", command, data, isRequest, seq }`
- `{ op: "room.state", state, reason? }`
- `{ op: "error", code, message }`
