import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.spec.ts", "test/**/*.test.ts"],
    testTimeout: 15_000,
    hookTimeout: 15_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL:
        process.env.DATABASE_URL ?? "postgresql://leveldev:leveldev@localhost:5433/leveldev_test",
      JWT_ACCESS_SECRET: "test-access-secret-min-32-characters!!",
      JWT_REFRESH_SECRET: "test-refresh-secret-min-32-characters!!",
      WEB_ORIGIN: "http://localhost:5173",
      LLM_API_KEY: "",
      ANTHROPIC_API_KEY: "",
    },
  },
});
