import { dirSync } from "tmp";
import { describe, it, vi } from "vitest";

import { inspectNpmPack } from "../src/module/inspect-npm-pack.ts";

describe("package", function (): void {
  it("exported files", function ({ expect }): void {
    expect(inspectNpmPack()).toMatchSnapshot();
  }, 5000);

  it("works when the temporary directory contains spaces", function ({
    expect,
  }): void {
    const dir = dirSync({ prefix: "npm pack " });
    try {
      vi.stubEnv("TMPDIR", dir.name);
      vi.stubEnv("TEMP", dir.name);
      vi.stubEnv("TMP", dir.name);

      expect(inspectNpmPack().name).toBe("vis-dev-utils");
    } finally {
      vi.unstubAllEnvs();
      dir.removeCallback();
    }
  });
});
