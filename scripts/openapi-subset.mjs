// Writes the part of an OpenAPI document this SDK is generated from: the operations of INCLUDED_TAGS and the
// components they reach (filterSpec of generate.mjs).
//
//   node scripts/openapi-subset.mjs <in.json> <out.json>
//
// CI compares the subsets of two versions of the document with oasdiff, so a breaking change only fails a build
// when it touches what the SDK covers.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { filterSpec } from "./generate.mjs";

/** Reads the document at `input` and writes its SDK subset to `output`. */
export function subsetFile(input, output) {
  const subset = filterSpec(JSON.parse(readFileSync(input, "utf8")));
  writeFileSync(output, `${JSON.stringify(subset, null, 2)}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) {
    console.error("usage: node scripts/openapi-subset.mjs <in.json> <out.json>");
    process.exit(2);
  }
  subsetFile(input, output);
}
