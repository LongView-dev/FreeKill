# FreeKill Web Layer

This directory contains a LAN-first web wrapper for FreeKill:

- `contracts/`: frozen command contract for web clients.
- `gateway/`: Node.js Fastify gateway (REST + WS + bridge client).
- `h5/`: Vue 3 mobile web client.
- `bridge/`: JSON-RPC bridge interface spec for C++ main server integration.

## Quick Start (LAN)

1. Start gateway in mock mode (no C++ bridge):

```bash
cd web/gateway
cp .env.example .env
# set BRIDGE_MODE=mock
npm install
npm run dev
```

2. Start H5 client:

```bash
cd web/h5
cp .env.example .env
npm install
npm run dev -- --host
```

3. Open `http://<LAN-IP>:5173` on phone.

## Docker Compose

Use repository root compose file:

```bash
docker compose -f docker-compose.web.yml up --build
```

Default ports:

- H5: `8080`
- Gateway: `3000`
- FreeKill server: `9527`
