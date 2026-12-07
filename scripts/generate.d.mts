// Types of scripts/generate.mjs for the tests.
export declare const INCLUDED_TAGS: string[];
export declare const generatedDir: string;
export declare const publicSpecFile: string;
export declare function loadSpec(): Record<string, unknown>;
export declare function hasGo(): boolean;
export declare function filterSpec(doc: Record<string, unknown>): Record<string, unknown>;
export declare function render(doc: Record<string, unknown>): Promise<Record<string, string>>;
