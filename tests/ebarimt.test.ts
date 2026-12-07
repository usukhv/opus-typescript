import { describe, expect, it } from "vitest";

import { client, json, list, mockFetch, type RecordedCall } from "./helpers.js";

const KEY = /^[0-9a-f-]{32,36}$/;

const line = (call: RecordedCall) => `${call.method} ${call.url.pathname}${call.url.search}`;

describe("ebarimt", () => {
  it("maps every method to its operation and keys the writes", async () => {
    const { calls, fetch } = mockFetch(json(list([], null)));
    const opus = client(fetch);

    await opus.ebarimt.createMerchant({
      tin: "96200190874",
      name: "Duo Studio",
      district_code: "3506",
      classification_code: "8414100",
    });
    await opus.ebarimt.listMerchants({ status: "active", limit: 5 });
    await opus.ebarimt.retrieveMerchant("emr_1");
    await opus.ebarimt.createMerchantVerification("emr_1", { registration_number: "0190874" });
    await opus.ebarimt.taxpayer("7277609");
    await opus.ebarimt.issueReceipt({ merchant_id: "emr_1", amount: 180000, name: "Guitar lesson" });
    await opus.ebarimt.listReceipts({ merchant_id: "emr_1" });
    await opus.ebarimt.retrieveReceipt("erc_1");
    await opus.ebarimt.voidReceipt("erc_1");
    await opus.ebarimt.cancelVoidRequest("erc_1");

    expect(calls.map(line)).toEqual([
      "POST /v1/ebarimt/merchants",
      "GET /v1/ebarimt/merchants?status=active&limit=5",
      "GET /v1/ebarimt/merchants/emr_1",
      "POST /v1/ebarimt/merchants/emr_1/verification",
      "GET /v1/ebarimt/taxpayers/7277609",
      "POST /v1/ebarimt/receipts",
      "GET /v1/ebarimt/receipts?merchant_id=emr_1",
      "GET /v1/ebarimt/receipts/erc_1",
      "POST /v1/ebarimt/receipts/erc_1/void",
      "POST /v1/ebarimt/receipts/erc_1/void_request/cancel",
    ]);
    expect(calls[0]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[5]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[8]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[9]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[3]!.headers.has("idempotency-key")).toBe(false);
    expect(calls[3]!.method).toBe("POST");
    expect(JSON.parse(calls[3]!.body ?? "{}")).toEqual({ registration_number: "0190874" });
    expect(calls[4]!.headers.has("idempotency-key")).toBe(false);
  });
});
