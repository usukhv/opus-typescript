// Types of scripts/generate-tools.mjs for the tests.
export declare const toolsFile: string;
export declare const publicToolsFile: string;
export declare function loadTools(): { tools: Record<string, unknown>[] };
export declare function scopeRules(doc: Record<string, unknown>): {
  legacy: Record<string, string[]>;
  implied: Record<string, string[]>;
};
export declare function renderTools(catalogue: { tools: Record<string, unknown>[] }, doc: Record<string, unknown>): string;
