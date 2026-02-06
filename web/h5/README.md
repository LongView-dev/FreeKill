# FreeKill H5 Client

Vue 3 + Pinia + Vite mobile-first client.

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
