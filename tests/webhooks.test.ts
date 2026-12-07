import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import { OpusError, unwrapWebhook, verifyWebhook, WebhookVerificationError } from "../src/index.js";
import { client, mockFetch } from "./helpers.js";

// The vector of services/api/internal/webhook/sign_test.go (TestSign_KnownVector): HMAC-SHA256 under the
// secret of "<t>.<body>", hex.
const GO_VECTOR = {
  secret: "whsec_test",
  timestamp: 1700000000,
  body: '{"a":1}',
  header: "t=1700000000,v1=38877139021993b830af32feea6e18a8da83eb2f6e49ee50bd9e4cf4ca4d3789",
};

// A delivery with a UTF-8 (Cyrillic) body, signed with `openssl dgst -sha256 -hmac` over the same bytes.
const EVENT = {
  secret: "whsec_Zk3mQ9pL2xV7nB4cR8tY1wE6",
  timestamp: 1731484800,
  body: '{"id":"6f1f8b1e-2f0b-4d0e-9a51-0c9f6f7c2a11","type":"message.received","created_at":"2026-11-13T08:00:00Z","workspace_id":null,"data":{"text":"Сайн байна уу"}}',
  header: "t=1731484800,v1=4ad08296ca60ffbc2a0d0e70aa567c084f7a007e7887c285b56c4fdb0ed06597",
};

const at = (seconds: number) => ({ now: seconds * 1000 });

/** Signs like webhook.Sign in Go, with node:crypto, to cross-check the Web Crypto verifier. */
function sign(secret: string, timestamp: number, body: string): string {
  const mac = createHmac("sha256", secret).update(`${timestamp}.`).update(body).digest("hex");
  return `t=${timestamp},v1=${mac}`;
}

describe("webhook verification", () => {
  it("accepts the Go known vector", async () => {
    expect(sign(GO_VECTOR.secret, GO_VECTOR.timestamp, GO_VECTOR.body)).toBe(GO_VECTOR.header);
    await expect(
      verifyWebhook(GO_VECTOR.body, { "Opus-Signature": GO_VECTOR.header }, GO_VECTOR.secret, at(GO_VECTOR.timestamp)),
    ).resolves.toBeUndefined();
  });

  it("unwraps a UTF-8 event from a string, bytes or an ArrayBuffer", async () => {
    const headers = new Headers({ "opus-signature": EVENT.header, "opus-event-type": "message.received" });
    const bytes = new TextEncoder().encode(EVENT.body);
    for (const body of [EVENT.body, bytes, bytes.buffer.slice(0)]) {
      const event = await unwrapWebhook(body, headers, EVENT.secret, at(EVENT.timestamp));
      expect(event.type).toBe("message.received");
      expect((event.data as unknown as { text: string }).text).toBe("Сайн байна уу");
    }
  });

  it("reads Node-style headers in any case and array values", async () => {
    const nodeHeaders = { "OPUS-SIGNATURE": [EVENT.header], "content-type": "application/json" };
    await expect(verifyWebhook(EVENT.body, nodeHeaders, EVENT.secret, at(EVENT.timestamp))).resolves.toBeUndefined();
  });

  it("rejects a wrong secret, a changed body and a re-serialised body", async () => {
    const headers = { "opus-signature": EVENT.header };
    const now = at(EVENT.timestamp);
    await expect(verifyWebhook(EVENT.body, headers, "whsec_other", now)).rejects.toThrow(WebhookVerificationError);
    await expect(verifyWebhook(EVENT.body.replace("уу", "уу!"), headers, EVENT.secret, now)).rejects.toThrow(
      /No signature matches/,
    );
    const reserialised = JSON.stringify(JSON.parse(EVENT.body), null, 2);
    await expect(verifyWebhook(reserialised, headers, EVENT.secret, now)).rejects.toThrow(WebhookVerificationError);
  });

  it("rejects a parsed object instead of the raw body", async () => {
    const parsed = JSON.parse(EVENT.body) as unknown as string;
    await expect(
      verifyWebhook(parsed, { "opus-signature": EVENT.header }, EVENT.secret, at(EVENT.timestamp)),
    ).rejects.toThrow(/raw request body/);
  });

  it("enforces the 5 minute tolerance in both directions", async () => {
    const headers = { "opus-signature": EVENT.header };
    const t = EVENT.timestamp;
    await expect(verifyWebhook(EVENT.body, headers, EVENT.secret, at(t + 300))).resolves.toBeUndefined();
    await expect(verifyWebhook(EVENT.body, headers, EVENT.secret, at(t - 300))).resolves.toBeUndefined();
    await expect(verifyWebhook(EVENT.body, headers, EVENT.secret, at(t + 301))).rejects.toThrow(/seconds from now/);
    await expect(verifyWebhook(EVENT.body, headers, EVENT.secret, at(t - 301))).rejects.toThrow(/seconds from now/);
    await expect(
      verifyWebhook(EVENT.body, headers, EVENT.secret, { ...at(t + 3600), toleranceSeconds: 3600 }),
    ).resolves.toBeUndefined();
  });

  it("rejects missing and malformed signature headers", async () => {
    const now = at(EVENT.timestamp);
    await expect(verifyWebhook(EVENT.body, {}, EVENT.secret, now)).rejects.toThrow(/no Opus-Signature/);
    for (const header of ["", "t=abc,v1=00", "v1=" + "a".repeat(64), `t=${EVENT.timestamp}`, `t=${EVENT.timestamp},v1=XYZ`]) {
      await expect(verifyWebhook(EVENT.body, { "opus-signature": header }, EVENT.secret, now)).rejects.toThrow(
        WebhookVerificationError,
      );
    }
  });

  it("accepts any matching v1 among several", async () => {
    const [, valid] = EVENT.header.split(",");
    const header = `t=${EVENT.timestamp},v1=${"0".repeat(64)},${valid}`;
    await expect(
      verifyWebhook(EVENT.body, { "opus-signature": header }, EVENT.secret, at(EVENT.timestamp)),
    ).resolves.toBeUndefined();
  });

  it("matches node:crypto signatures for many bodies and secrets", async () => {
    for (let i = 0; i < 25; i++) {
      const secret = `whsec_${Math.random().toString(36).slice(2)}`;
      const body = JSON.stringify({ i, text: "x".repeat(i * 37), mn: "Өглөөний мэнд" });
      const header = sign(secret, GO_VECTOR.timestamp + i, body);
      await expect(
        verifyWebhook(body, { "opus-signature": header }, secret, at(GO_VECTOR.timestamp + i)),
      ).resolves.toBeUndefined();
    }
  });

  it("is reachable from the client, with a default secret", async () => {
    const { fetch } = mockFetch();
    const opus = client(fetch, { webhookSecret: EVENT.secret });
    const event = await opus.webhooks.unwrap(EVENT.body, { "opus-signature": EVENT.header }, undefined, at(EVENT.timestamp));
    expect(event.id).toBe("6f1f8b1e-2f0b-4d0e-9a51-0c9f6f7c2a11");

    const noSecret = client(fetch);
    await expect(noSecret.webhooks.verify(EVENT.body, { "opus-signature": EVENT.header })).rejects.toThrow(OpusError);
    await expect(
      noSecret.webhooks.verify(EVENT.body, { "opus-signature": EVENT.header }, EVENT.secret, at(EVENT.timestamp)),
    ).resolves.toBeUndefined();
  });
});
