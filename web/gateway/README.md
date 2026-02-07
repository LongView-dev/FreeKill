# FreeKill Web Gateway

Node.js Fastify service that exposes:

- REST API for auth/private rooms/ws tokens
- WebSocket endpoint `/ws/game`
- Unix socket JSON-RPC bridge adapter (`session.*` methods)

## Production run (Ubuntu 22/24)

```bash
cd web/gateway
npm ci
npm run build
```

Recommended systemd service (`/etc/systemd/system/freekill-web-gateway.service`):

```ini
[Unit]
Description=FreeKill Web Gateway
After=network.target freekill-server.service

[Service]
Type=simple
WorkingDirectory=/opt/FreeKill/web/gateway
Environment=HOST=127.0.0.1
Environment=PORT=3000
Environment=JWT_SECRET=replace-with-strong-random
Environment=WS_TOKEN_TTL_SEC=60
Environment=BRIDGE_MODE=socket
Environment=BRIDGE_SOCKET_PATH=/tmp/freekill-web-bridge.sock
ExecStart=/usr/bin/node dist/index.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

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
- `POST /api/rooms/:roomId/resolve`
- `POST /api/session/ws-token`
- `GET /api/rooms/:roomId`
- `POST /api/rooms/:roomId/start`

Room flow fields:

- `phase`: `waiting_owner | ready | started`
- `realRoomId`: real FreeKill room id resolved via bridge
- `roomCode`: 6-char invite code for friends

## WS protocol

Client -> server:

- `{ op: "room.command", command, data }`
- `{ op: "room.reply", data }`
- `{ op: "heartbeat", ts }`

Server -> client:

- `{ op: "room.notify", command, data, isRequest, seq }`
- `{ op: "room.state", state, reason? }`
- `{ op: "error", code, message }`

## Operations checklist

- Keep gateway bound to loopback (`HOST=127.0.0.1`)
- Use nginx for public ingress
- Do not expose `3000` to internet
