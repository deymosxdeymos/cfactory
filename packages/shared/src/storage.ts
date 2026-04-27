import { mkdir } from "node:fs/promises";

export async function ensureDirs(paths: string[]): Promise<void> {
  await Promise.all(paths.map((path) => mkdir(path, { recursive: true })));
}
