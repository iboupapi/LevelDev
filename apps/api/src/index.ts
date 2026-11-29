import { startServer } from "./app.js";
import { getEnv } from "./config/env.js";
import { logger } from "./common/logger.js";

try {
  getEnv(); // validate env at boot — refuse to start on invalid config
} catch (err) {
  logger.fatal({ err }, "invalid_env");
  process.exit(1);
}

const server = startServer();

function shutdown(signal: string) {
  logger.info({ signal }, "shutting_down");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => {
  shutdown("SIGTERM");
});
process.on("SIGINT", () => {
  shutdown("SIGINT");
});
