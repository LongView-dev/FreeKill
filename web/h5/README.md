# FreeKill H5 Client

Vue 3 + Pinia + Vite mobile-first client.

## MVP room flow

- Owner creates web private room and shares 6-char invite code.
- Owner enters `/game`, connects websocket, sends `CreateRoom` automatically.
- Friends join by invite code, then enter `/game`.
- Players send `EnterRoom` with resolved `realRoomId` automatically.
- Owner starts game via `StartGame` command.

## Pages

- `/login`: account login
- `/room`: create/join private room
- `/game`: websocket gameplay page

## Request coverage (MVP)

`RequestController` handles:

- `PlayCard`
- `AskForUseActiveSkill`
- `AskForUseCard`
- `AskForResponseCard`
- `AskForChoice`
- `AskForChoices`
- `AskForCardChosen`

Fallback path: manual JSON reply editor in request panel.

## Run

```bash
npm install
npm run dev -- --host
```

Set `VITE_API_BASE` in `.env` if gateway is on a different host.

For production (nginx static hosting):

```bash
npm ci
npm run build
```

Deploy `dist/` to nginx root, and reverse proxy `/api` + `/ws` to gateway.

When `VITE_API_BASE` is empty, client uses same-origin API (recommended for nginx).
