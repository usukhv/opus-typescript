import { describe, expect, it } from "vitest";

import {
  AuthenticationError,
  BadRequestError,
  ConflictError,
  InternalServerError,
  NotFoundError,
  OpusAPIError,
  OpusError,
  PaymentRequiredError,
  PermissionDeniedError,
  RateLimitError,
  UnprocessableEntityError,
} from "../src/index.js";
import { parseRetryAfter } from "../src/errors.js";
import { client, mockFetch, problem, REQUEST_ID } from "./helpers.js";

async function failure(response: Response): Promise<OpusError> {
  const { fetch } = mockFetch(response);
  try {
    await client(fetch, { maxRetries: 0 }).me.retrieve();
  } catch (error) {
    return error as OpusError;
  }
  throw new Error("expected the call to fail");
}

describe("errors", () => {
  it("lifts every member of a problem details body", async () => {
    const error = await failure(
      problem(422, "outside_window", {
        title: "Outside the messaging window",
        detail: "The 24-hour window closed at 2026-11-12T10:00:00Z. Send a template.",
        error_type: "invalid_request",
        field: "text",
        hint: "Use POST /v1/whatsapp/messages with a template.",
        details: { window_expires_at: "2026-11-12T10:00:00Z", allowed: ["template"] },
      }),
    );
    expect(error).toBeInstanceOf(UnprocessableEntityError);
    expect(error).toBeInstanceOf(OpusAPIError);
    expect(error).toBeInstanceOf(OpusError);
    expect(error.name).toBe("UnprocessableEntityError");
    expect(error.status).toBe(422);
    expect(error.code).toBe("outside_window");
    expect(error.errorType).toBe("invalid_request");
    expect(error.requestId).toBe(REQUEST_ID);
    expect(error.retryable).toBe(false);
    expect(error.retryAfter).toBeNull();
    expect(error.field).toBe("text");
    expect(error.hint).toBe("Use POST /v1/whatsapp/messages with a template.");
    expect(error.details).toEqual({ window_expires_at: "2026-11-12T10:00:00Z", allowed: ["template"] });
    expect(error.docUrl).toBe("https://docs.opus.mn/errors/outside_window");
    expect(error.message).toBe("422 outside_window: The 24-hour window closed at 2026-11-12T10:00:00Z. Send a template.");
    expect(error.problem?.title).toBe("Outside the messaging window");
    expect(error.headers?.get("x-request-id")).toBe(REQUEST_ID);
  });

  it.each([
    [400, "invalid_input", BadRequestError],
    [401, "invalid_api_key", AuthenticationError],
    [402, "insufficient_balance", PaymentRequiredError],
    [403, "insufficient_scope", PermissionDeniedError],
    [404, "not_found", NotFoundError],
    [409, "workspace_exists", ConflictError],
    [422, "idempotency_conflict", UnprocessableEntityError],
    [429, "daily_cap_exceeded", RateLimitError],
    [500, "internal_error", InternalServerError],
    [503, "unavailable", InternalServerError],
    [413, "payload_too_large", OpusAPIError],
  ])("maps %i to its class", async (status, code, ErrorClass) => {
    const error = await failure(problem(status, code, { retry_after: status === 429 ? 3600 : null }));
    expect(error).toBeInstanceOf(ErrorClass);
    expect(error.code).toBe(code);
    expect(error.status).toBe(status);
  });

  it("describes a response that is not problem details", async () => {
    const error = await failure(
      new Response("<html>Bad Gateway</html>", {
        status: 502,
        statusText: "Bad Gateway",
        headers: { "content-type": "text/html", "x-request-id": "req_gateway", "retry-after": "2" },
      }),
    );
    expect(error).toBeInstanceOf(InternalServerError);
    expect(error.code).toBeNull();
    expect(error.requestId).toBe("req_gateway");
    expect(error.retryable).toBe(true);
    expect(error.retryAfter).toBe(2);
    expect(error.docUrl).toBeNull();
    expect(error.message).toBe("502 Bad Gateway");
  });

  it("reads the insufficient_scope details", async () => {
    const error = await failure(
      problem(403, "insufficient_scope", {
        error_type: "permission",
        details: { required_scope: "keys:write", reason: "missing_scope" },
      }),
    );
    expect(error.errorType).toBe("permission");
    expect(error.details?.required_scope).toBe("keys:write");
  });

  it("parses Retry-After as seconds or an HTTP date", () => {
    const now = Date.parse("2026-11-13T08:00:00Z");
    expect(parseRetryAfter("30", now)).toBe(30);
    expect(parseRetryAfter("Fri, 13 Nov 2026 08:00:10 GMT", now)).toBe(10);
    expect(parseRetryAfter("soon", now)).toBeNull();
    expect(parseRetryAfter(null, now)).toBeNull();
  });
});
