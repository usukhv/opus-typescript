import { describe, expect, it } from "vitest";

import { type BroadcastCreateParams, ConflictError, type Opus, type OpusError } from "../src/index.js";
import { client, json, list, mockFetch, problem, type RecordedCall } from "./helpers.js";

const KEY = /^[0-9a-f-]{32,36}$/;

const line = (call: RecordedCall) => `${call.method} ${call.url.pathname}${call.url.search}`;

/** Runs the calls against a fetch that answers every one with an empty list, and returns what was sent. */
async function record(run: (opus: Opus) => Promise<unknown>): Promise<RecordedCall[]> {
  const { calls, fetch } = mockFetch(json(list([], null)));
  await run(client(fetch));
  return calls;
}

async function failure(response: Response, run: (opus: Opus) => PromiseLike<unknown>): Promise<OpusError> {
  const { fetch } = mockFetch(response);
  try {
    await run(client(fetch, { maxRetries: 0 }));
  } catch (error) {
    return error as OpusError;
  }
  throw new Error("expected the call to fail");
}

describe("broadcasts", () => {
  it("maps every method to its operation", async () => {
    const body = {
      channel: "telegram" as const,
      account: "acct_1",
      audience: { tags: { all: ["vip"] } },
      text: "Hi {{name|there}}",
    };
    const calls = await record(async (opus) => {
      await opus.broadcasts.create(body);
      await opus.broadcasts.dryRun(body);
      await opus.broadcasts.list({ status: "completed", limit: 5 });
      await opus.broadcasts.retrieve("bcast_1");
      await opus.broadcasts.listRecipients("bcast_1", { status: "skipped" });
      await opus.broadcasts.cancel("bcast_1");
      await opus.broadcasts.approve("bcast_1");
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/broadcasts",
      "POST /v1/broadcasts/dry-run",
      "GET /v1/broadcasts?status=completed&limit=5",
      "GET /v1/broadcasts/bcast_1",
      "GET /v1/broadcasts/bcast_1/recipients?status=skipped",
      "POST /v1/broadcasts/bcast_1/cancel",
      "POST /v1/broadcasts/bcast_1/approve",
    ]);
    expect(JSON.parse(calls[0]!.body!)).toEqual(body);
    expect(JSON.parse(calls[1]!.body!)).toEqual(body);
    for (const i of [0, 5, 6]) expect(calls[i]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[1]!.headers.has("idempotency-key")).toBe(false);
  });

  it("sends quick replies, buttons, a layout and an attachment as given", async () => {
    const rich: BroadcastCreateParams = {
      channel: "telegram",
      account: "acct_1",
      audience: { contact_ids: ["ct_1"] },
      text: "Which size?",
      quick_replies: [{ title: "Small", payload: "SIZE_S" }],
      buttons: [{ type: "url", title: "Size guide", url: "https://shop.example.com/sizes" }],
      channel_data: { channel: "telegram", remove_keyboard: false },
    };
    const media: BroadcastCreateParams = {
      channel: "whatsapp",
      account: "acct_2",
      audience: { segment_id: "seg_1" },
      attachment: { type: "image", url: "https://shop.example.com/sale.png" },
    };
    const calls = await record(async (opus) => {
      await opus.broadcasts.create(rich);
      await opus.broadcasts.dryRun(media);
    });
    expect(JSON.parse(calls[0]!.body!)).toEqual(rich);
    expect(JSON.parse(calls[1]!.body!)).toEqual(media);
  });

  it("iterates the recipients of a broadcast across pages on the same path", async () => {
    const { calls, fetch } = mockFetch(
      json(list([{ contact_id: "ct_1" }, { contact_id: "ct_2" }], "c_2")),
      json(list([{ contact_id: "ct_3" }], null)),
    );
    const ids: string[] = [];
    for await (const r of client(fetch).broadcasts.listRecipients("bcast_1", {
      status: "queued",
    }))
      ids.push(r.contact_id);
    expect(ids).toEqual(["ct_1", "ct_2", "ct_3"]);
    expect(calls.map(line)).toEqual([
      "GET /v1/broadcasts/bcast_1/recipients?status=queued",
      "GET /v1/broadcasts/bcast_1/recipients?status=queued&cursor=c_2",
    ]);
  });

  it("maps a refused approval to ConflictError", async () => {
    const error = await failure(problem(409, "invalid_transition"), (opus) => opus.broadcasts.approve("bcast_1"));
    expect(error).toBeInstanceOf(ConflictError);
  });
});
