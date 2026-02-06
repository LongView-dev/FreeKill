# WebSessionBridge JSON-RPC Interface

Transport: Unix domain socket, newline-delimited JSON-RPC 2.0 packets.

## Requests

1. `session.create`

```json
{"jsonrpc":"2.0","id":1,"method":"session.create","params":{"username":"alice","password":"***"}}
```

Response:

```json
{"jsonrpc":"2.0","id":1,"result":{"sessionId":"sess_xxx","userId":"u1","nickname":"Alice"}}
```

2. `session.close`

```json
{"jsonrpc":"2.0","id":2,"method":"session.close","params":{"sessionId":"sess_xxx"}}
```

3. `session.command`

```json
{"jsonrpc":"2.0","id":3,"method":"session.command","params":{"sessionId":"sess_xxx","command":"EnterRoom","data":["room_1",""]}}
```

4. `session.reply`

```json
{"jsonrpc":"2.0","id":4,"method":"session.reply","params":{"sessionId":"sess_xxx","data":{"card":1,"targets":[2]}}}
```

5. `session.subscribe`

```json
{"jsonrpc":"2.0","id":5,"method":"session.subscribe","params":{"sessionId":"sess_xxx"}}
```

## Notifications

Bridge pushes session notifications via JSON-RPC notification:

```json
{
  "jsonrpc": "2.0",
  "method": "session.event",
  "params": {
    "sessionId": "sess_xxx",
    "command": "AskForUseCard",
    "data": ["nullification", ".", "#AskForNullification", true, {}],
    "isRequest": true
  }
}
```

## Binary payload rule

When payload includes binary data, wrap it as:

```json
{"$bin":"<base64>"}
```

Gateway will convert wrapper to `Uint8Array` before forwarding to bridge, and convert bridge binary back to JSON-safe wrapper for browser clients.
