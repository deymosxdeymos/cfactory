import { ensureWorkerStorageDirs, loadWorkerConfig } from "./config";
import { createRedisConnection, RedisJobStore } from "./job-store";
import { createImageWorker } from "./worker";

const config = loadWorkerConfig();
await ensureWorkerStorageDirs(config);

const redis = createRedisConnection(config.redisUrl);
const jobStore = new RedisJobStore(redis);
const worker = createImageWorker(redis, jobStore, { concurrency: config.concurrency });

console.log("Image worker is running.");

async function shutdown(): Promise<void> {
  await worker.close();
  await redis.quit();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
