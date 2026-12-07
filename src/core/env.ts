/** Reads an environment variable on Node, Bun and Deno; undefined where there is none (browsers, Workers). */
export function readEnv(name: string): string | undefined {
  const scope = globalThis as {
    process?: { env?: Record<string, string | undefined> };
    Deno?: { env?: { get(name: string): string | undefined } };
  };
  try {
    const value = scope.process?.env?.[name] ?? scope.Deno?.env?.get(name);
    return value?.trim() || undefined;
  } catch {
    return undefined; // Deno without --allow-env.
  }
}

/**
 * The webhook secrets of OPUS_WEBHOOK_SECRET: one secret, or several separated by commas (the new and the
 * replaced one while a rotation overlaps).
 */
export function envWebhookSecrets(): string[] {
  return (readEnv("OPUS_WEBHOOK_SECRET") ?? "")
    .split(",")
    .map((secret) => secret.trim())
    .filter((secret) => secret !== "");
}
