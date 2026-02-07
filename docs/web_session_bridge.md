# Web Session Bridge

`WebSessionBridge` exposes a local JSON-RPC endpoint so a Web gateway can drive a normal
`ServerPlayer` session without changing Lua game logic.

## H5 private-server architecture (MVP)

- `freekill-server` listens game traffic and exposes local bridge socket.
- `web-gateway` talks to bridge socket and provides REST + WS for H5.
- `web-h5` is hosted by nginx and accesses gateway through same origin.
- Public network only exposes `80` (and optional `443` later).

## Enable

The bridge is disabled by default. Configure one of:

- `WEB_BRIDGE_SOCKET` environment variable
- `webBridgeSocket` in `freekill.server.config.json`

Example:

```json
{
  "webBridgeSocket": "/tmp/freekill-web-bridge.sock"
}
```

systemd environment alternative:

```bash
WEB_BRIDGE_SOCKET=/tmp/freekill-web-bridge.sock
```

## Transport

- Unix domain socket (`QLocalServer`)
- newline-delimited JSON-RPC 2.0 objects
- one request per line, one response per line

## RPC methods

### `session.create`

Request params:

```json
{ "username": "alice", "password": "secret" }
```

Result:

```json
{ "sessionId": "...", "userId": "123", "nickname": "alice" }
```

### `session.command`

Request params:

```json
{ "sessionId": "...", "command": "CreateRoom", "data": {} }
```

Forwards as `ServerPlayer::onNotificationGot(command, cbor(data))`.

### `session.reply`

Request params:

```json
{ "sessionId": "...", "data": {} }
```

Forwards as `ServerPlayer::pushBridgeReply(cbor(data))`.

### `session.subscribe`

Request params:

```json
{ "sessionId": "..." }
```

Registers the current socket as an event subscriber for the session.

### `session.close`

Request params:

```json
{ "sessionId": "..." }
```

Closes the session and kicks the mapped `ServerPlayer`.

## Event stream

Subscribers receive JSON-RPC notifications:

```json
{
  "jsonrpc": "2.0",
  "method": "session.event",
  "params": {
    "sessionId": "...",
    "command": "AskForUseCard",
    "data": {},
    "isRequest": true
  }
}
```

`isRequest = true` corresponds to server request packets, `false` to notify packets.

## Payload conversion

- incoming RPC payloads: JSON -> CBOR
- outgoing game payloads: CBOR -> JSON
- raw binary payloads are wrapped as:

```json
{ "$bin": "<base64>" }
```

Special reply sentinels (`__notready`, `__cancel`) are passed through as strings.

## Deployment notes (Ubuntu 22/24)

- Run FreeKill and gateway as systemd services.
- Bind gateway to loopback (`127.0.0.1:3000`).
- nginx proxies `/api/` and `/ws/` to gateway.
- Cloud security group + UFW allow only `22` and `80` publicly.
- Keep `9527` and `3000` private.
