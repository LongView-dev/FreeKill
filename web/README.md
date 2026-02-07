# FreeKill Web Layer

This directory contains the web stack for FreeKill private servers:

- `contracts/`: frozen command contract for web clients.
- `gateway/`: Node.js Fastify gateway (REST + WS + bridge client).
- `h5/`: Vue 3 mobile web client.
- `bridge/`: JSON-RPC bridge interface spec for C++ main server integration.

## Production target (MVP)

- One Ubuntu server (22/24)
- Public access via `http://<server-ip>`
- `freekill-server` + `web-gateway` as local services
- `nginx` exposes only `80`
- Keep `9527` and `3000` closed to public network

## Deploy summary (Ubuntu)

1. Build and run FreeKill server with bridge socket enabled.
2. Build and run `web/gateway` in `BRIDGE_MODE=socket`.
3. Build `web/h5` static files.
4. Configure nginx reverse proxy:
   - `/` -> H5 static files
   - `/api/` -> `127.0.0.1:3000`
   - `/ws/` -> `127.0.0.1:3000`

Detailed commands are in:

- `web/gateway/README.md`
- `web/h5/README.md`
- `docs/web_session_bridge.md`
