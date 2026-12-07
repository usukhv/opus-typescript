import { describe, expect, it } from "vitest";

import { OpusError, Page, type ApiKey } from "../src/index.js";
import { client, json, list, mockFetch, problem } from "./helpers.js";

const key = (n: number) => ({ id: `key_${n}`, object: "api_key" }) as ApiKey;

function threePages() {
  return mockFetch(
    json(list([key(1), key(2)], "c_2")),
    json(list([key(3), key(4)], "c_3")),
    json(list([key(5)], null)),
  );
}

describe("pagination", () => {
  it("iterates every item of every page with for await", async () => {
    const { calls, fetch } = threePages();
    const ids: string[] = [];
    for await (const item of client(fetch).apiKeys.list({ limit: 2 })) ids.push(item.id);

    expect(ids).toEqual(["key_1", "key_2", "key_3", "key_4", "key_5"]);
    expect(calls.map((c) => c.url.search)).toEqual(["?limit=2", "?limit=2&cursor=c_2", "?limit=2&cursor=c_3"]);
  });

  it("keeps the filters on later pages", async () => {
    const { calls, fetch } = mockFetch(json(list([], "c_2")), json(list([], null)));
    for await (const _ of client(fetch).webhooks.deliveries.list({ status: "dead" })) void _;
    expect(calls[1]!.url.searchParams.get("status")).toBe("dead");
    expect(calls[1]!.url.searchParams.get("cursor")).toBe("c_2");
  });

  it("stops early when the loop breaks", async () => {
    const { calls, fetch } = threePages();
    for await (const item of client(fetch).apiKeys.list()) {
      if (item.id === "key_2") break;
    }
    expect(calls).toHaveLength(1);
  });

  it("gives page-level access with hasMore and nextPage", async () => {
    const { fetch } = threePages();
    const first = await client(fetch).apiKeys.list();
    expect(first).toBeInstanceOf(Page);
    expect(first.data.map((k) => k.id)).toEqual(["key_1", "key_2"]);
    expect(first.hasMore).toBe(true);
    expect(first.nextCursor).toBe("c_2");
    expect(first.hasNextPage()).toBe(true);

    const second = await first.nextPage();
    expect(second.data.map((k) => k.id)).toEqual(["key_3", "key_4"]);
    const last = await second.nextPage();
    expect(last.hasMore).toBe(false);
    expect(last.nextCursor).toBeNull();
    expect(last.hasNextPage()).toBe(false);
    expect(() => last.nextPage()).toThrow(OpusError);
  });

  it("walks pages with iterPages", async () => {
    const { fetch } = threePages();
    const first = await client(fetch).apiKeys.list();
    const sizes: number[] = [];
    for await (const page of first.iterPages()) sizes.push(page.data.length);
    expect(sizes).toEqual([2, 2, 1]);
  });

  it("gives each page's response through withResponse", async () => {
    const { fetch } = mockFetch(json(list([key(1)], null), 200, { "x-request-id": "req_page1" }));
    const { data, requestId } = await client(fetch).apiKeys.list().withResponse();
    expect(data.data).toHaveLength(1);
    expect(requestId).toBe("req_page1");
  });

  it("keeps the members of a particular list in body", async () => {
    const { fetch } = mockFetch(json({ ...list([], null), group_by: "day" }));
    const page = await client(fetch).workspaces.list();
    expect(page.body).toMatchObject({ group_by: "day" });
  });

  it("reads an empty next_cursor of an older list as the last page", async () => {
    const { fetch } = mockFetch(json({ data: [key(1)], next_cursor: "" }));
    const page = await client(fetch).requestList<ApiKey>("/conversations");
    expect(page.hasNextPage()).toBe(false);
    expect(page.nextCursor).toBeNull();
  });

  it("rejects the iteration when a later page fails", async () => {
    const { fetch } = mockFetch(json(list([key(1)], "c_2")), problem(404, "not_found"));
    const ids: string[] = [];
    await expect(async () => {
      for await (const item of client(fetch, { maxRetries: 0 }).apiKeys.list()) ids.push(item.id);
    }).rejects.toMatchObject({ status: 404, code: "not_found" });
    expect(ids).toEqual(["key_1"]);
  });
});
