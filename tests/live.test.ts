// Read-only smoke test against a running API. Skipped unless both variables are set:
//
//   OPUS_SDK_LIVE_KEY=opus_live_... OPUS_SDK_LIVE_BASE_URL=https://api.opus.mn/v1 pnpm -C sdks/typescript test
//
// It only reads (me, workspaces, keys, webhook endpoints, audit, requests, usage), so any key with the read
// scopes works; a missing scope is reported, not hidden.
import { beforeAll, describe, expect, it } from "vitest";

import { Opus, PermissionDeniedError } from "../src/index.js";

const key = process.env.OPUS_SDK_LIVE_KEY;
const baseURL = process.env.OPUS_SDK_LIVE_BASE_URL;

describe.skipIf(!key || !baseURL)("live API", () => {
  let opus: Opus;
  beforeAll(() => {
    opus = new Opus({ apiKey: key, baseURL });
  });

  it("describes the key", async () => {
    const { data, requestId, apiVersion } = await opus.me.retrieve().withResponse();
    expect(data.object).toBe("me");
    expect(requestId).toMatch(/^req_/);
    expect(apiVersion).toBe(opus.apiVersion);
  });

  it.each([
    ["workspaces", () => opus.workspaces.list({ limit: 2 })],
    ["api keys", () => opus.apiKeys.list({ limit: 2 })],
    ["webhook endpoints", () => opus.webhooks.endpoints.list({ limit: 2 })],
    ["audit entries", () => opus.audit.list({ limit: 2 })],
    ["requests", () => opus.requests.list({ limit: 2 })],
  ])("lists %s in the v1 envelope", async (_, call) => {
    try {
      const page = await call();
      expect(page.body.object).toBe("list");
      expect(typeof page.hasMore).toBe("boolean");
    } catch (error) {
      if (error instanceof PermissionDeniedError) {
        console.warn(`skipped: ${error.message}`);
        return;
      }
      throw error;
    }
  });

  it("reads usage", async () => {
    const usage = await opus.usage.retrieve({ group_by: "kind" });
    expect(usage.object).toBe("list");
    expect(usage.group_by).toBe("kind");
  });
});
