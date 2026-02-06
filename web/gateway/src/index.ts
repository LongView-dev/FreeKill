import { loadConfig } from "./config.js";
import { buildServer } from "./server.js";

async function main() {
  const config = loadConfig();
  const app = buildServer(config);

  try {
    await app.listen({ host: config.host, port: config.port });
    app.log.info({ host: config.host, port: config.port }, "gateway started");
  } catch (err) {
    app.log.error({ err }, "failed to start gateway");
    process.exit(1);
  }
}

void main();
