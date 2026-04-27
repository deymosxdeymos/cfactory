export function parseIntegerEnv(
  env: Record<string, string | undefined>,
  name: string,
  fallback: number,
  options: { positive?: boolean } = {},
): number {
  const raw = env[name];
  if (!raw) return fallback;

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  if (options.positive && parsed <= 0) return fallback;

  return parsed;
}
