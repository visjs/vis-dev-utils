import { describe, it } from "vitest";

import { inspectNpmPack } from "../src/module/inspect-npm-pack.ts";

describe("package", function (): void {
  it("exported files", function ({ expect }): void {
    expect(inspectNpmPack()).toMatchSnapshot();
  }, 5000);
});
