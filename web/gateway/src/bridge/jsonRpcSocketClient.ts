import net from "node:net";
import { EventEmitter } from "node:events";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params?: unknown;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: number;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

interface JsonRpcNotification {
  jsonrpc: "2.0";
  method: string;
  params?: unknown;
}

function parsePacket(line: string): JsonRpcResponse | JsonRpcNotification {
  const parsed = JSON.parse(line) as JsonRpcResponse | JsonRpcNotification;
  if (!parsed || parsed.jsonrpc !== "2.0") {
    throw new Error("invalid jsonrpc packet");
  }
  return parsed;
}

export class JsonRpcSocketClient {
  private reqId = 1;

  constructor(private readonly socketPath: string) {}

  async call(method: string, params?: unknown): Promise<unknown> {
    const id = this.reqId++;
    return new Promise<unknown>((resolve, reject) => {
      const socket = net.createConnection(this.socketPath);
      let buffer = "";

      const cleanup = () => {
        socket.removeAllListeners();
        socket.end();
      };

      socket.on("connect", () => {
        const req: JsonRpcRequest = {
          jsonrpc: "2.0",
          id,
          method,
          params,
        };
        socket.write(`${JSON.stringify(req)}\n`);
      });

      socket.on("data", (chunk) => {
        buffer += chunk.toString("utf8");
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          let packet: JsonRpcResponse | JsonRpcNotification;
          try {
            packet = parsePacket(line);
          } catch (err) {
            cleanup();
            reject(err);
            return;
          }

          if ("id" in packet && packet.id === id) {
            if (packet.error) {
              cleanup();
              reject(new Error(`rpc error ${packet.error.code}: ${packet.error.message}`));
              return;
            }
            cleanup();
            resolve(packet.result);
            return;
          }
        }
      });

      socket.on("error", (err) => {
        cleanup();
        reject(err);
      });

      socket.on("end", () => {
        reject(new Error("rpc socket ended before response"));
      });
    });
  }

  async subscribe(method: string, params: unknown, emitter: EventEmitter, notifyMethod: string): Promise<() => void> {
    const id = this.reqId++;
    const socket = net.createConnection(this.socketPath);
    let buffer = "";
    let subscribed = false;

    return new Promise<() => void>((resolve, reject) => {
      const unsubscribe = () => {
        socket.removeAllListeners();
        if (!socket.destroyed) {
          socket.end();
        }
      };

      socket.on("connect", () => {
        const req: JsonRpcRequest = {
          jsonrpc: "2.0",
          id,
          method,
          params,
        };
        socket.write(`${JSON.stringify(req)}\n`);
      });

      socket.on("data", (chunk) => {
        buffer += chunk.toString("utf8");
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const packet = parsePacket(line);

          if ("id" in packet) {
            if (packet.id !== id) continue;
            if (packet.error) {
              unsubscribe();
              reject(new Error(`rpc subscribe error ${packet.error.code}: ${packet.error.message}`));
              return;
            }
            subscribed = true;
            resolve(unsubscribe);
            continue;
          }

          if (packet.method === notifyMethod) {
            emitter.emit(notifyMethod, packet.params);
          }
        }
      });

      socket.on("error", (err) => {
        if (!subscribed) {
          reject(err);
        } else {
          emitter.emit("error", err);
        }
      });

      socket.on("end", () => {
        if (!subscribed) {
          reject(new Error("rpc subscribe socket ended before ack"));
        }
      });
    });
  }
}
