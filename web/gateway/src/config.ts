export interface GatewayConfig {
  host: string;
  port: number;
  jwtSecret: string;
  wsTokenTtlSec: number;
  bridgeMode: "mock" | "socket";
  bridgeSocketPath: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): GatewayConfig {
  return {
    host: env.HOST ?? "0.0.0.0",
    port: Number(env.PORT ?? 3000),
    jwtSecret: env.JWT_SECRET ?? "dev-only-change-me",
    wsTokenTtlSec: Number(env.WS_TOKEN_TTL_SEC ?? 60),
    bridgeMode: (env.BRIDGE_MODE === "socket" ? "socket" : "mock"),
    bridgeSocketPath: env.BRIDGE_SOCKET_PATH ?? "/tmp/freekill-web-bridge.sock",
  };
}
