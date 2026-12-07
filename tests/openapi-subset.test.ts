import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { subsetFile } from "../scripts/openapi-subset.mjs";

const doc = {
  openapi: "3.1.0",
  info: { title: "Opus API", version: "1" },
  paths: {
    "/me": { get: { tags: ["system"], operationId: "getMe", responses: { "200": { $ref: "#/components/responses/Me" } } } },
    "/internal": { get: { tags: ["not_in_the_sdk"], operationId: "internal", responses: {} } },
  },
  components: {
    responses: { Me: { content: { "application/json": { schema: { $ref: "#/components/schemas/Me" } } } } },
    schemas: { Me: { type: "object" }, Unused: { type: "object" } },
  },
};

const dir = mkdtempSync(join(tmpdir(), "opus-openapi-subset-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("openapi-subset", () => {
  it("keeps the operations of the SDK's tags and the components they reach", () => {
    const input = join(dir, "in.json");
    const output = join(dir, "out.json");
    writeFileSync(input, JSON.stringify(doc));
    subsetFile(input, output);
    const subset = JSON.parse(readFileSync(output, "utf8")) as typeof doc;
    expect(Object.keys(subset.paths)).toEqual(["/me"]);
    expect(Object.keys(subset.components.schemas)).toEqual(["Me"]);
    expect(Object.keys(subset.components.responses)).toEqual(["Me"]);
  });
});
