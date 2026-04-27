import { createApp } from "./app";
import { ensureStorageDirs, loadApiConfig } from "./config";
import { createQueueRedisConnection, createRedisConnection, RedisJobStore } from "./job-store";
import { BullImageJobQueue } from "./queue";

const config = loadApiConfig();
await ensureStorageDirs(config);

const redis = createRedisConnection(config.redisUrl);
const queueRedis = createQueueRedisConnection(config.redisUrl);
const jobStore = new RedisJobStore(redis);
const queue = new BullImageJobQueue(queueRedis);
const app = createApp({ config, jobStore, queue });

const server = Bun.serve({
  port: config.apiPort,
  fetch: app.fetch,
});

console.log(`API listening on http://localhost:${server.port}`);

async function shutdown(): Promise<void> {
  await queue.close();
  await Promise.all([redis.quit(), queueRedis.quit()]);
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
