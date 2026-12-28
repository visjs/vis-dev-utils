import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { dirSync } from "tmp";
import { describe, it } from "vitest";

const executable = resolve(
  spawnSync("npm", ["root"]).stdout.toString().slice(0, -1),
  "../bin/generate-examples-index.js",
);

const baseURL = "https://visjs.github.io/vis-test/";
const nmExamples = 6;
const title = "Test Examples";

interface OutputDirs {
  assets: string;
  dir: string;
  index: string;
  pages: string;
}

function prepareWorkplace(): OutputDirs {
  const dir = resolve(dirSync({ mode: 0o700 }).name);
  const assets = resolve(dir, "generated", "assets");
  const index = resolve(dir, "generated", "index");
  const pages = resolve(dir, "generated", "pages");

  return { assets, dir, index, pages };
}

function generate(options: {
  format?: "html" | "md";
  output: OutputDirs;
  threshold?: number;
  type: "okay" | "broken";
}): ReturnType<typeof spawnSync> {
  const { output, type, threshold = 100, format = "html" } = options;

  const examplesDir = resolve(
    dirname(fileURLToPath(new URL(import.meta.url))),
    type === "broken" ? "broken-examples" : "examples",
  );
  const verify = "" + threshold;

  return spawnSync(
    "node",
    [
      executable,
      ...[
        ["--assets-local-directory", output.assets],
        ["--assets-web-directory", "/public/examples/assets"],
        ["--base-url", baseURL],
        ["--container-id", "test-element"],
        ["--examples-local-directory", examplesDir],
        ["--examples-web-directory", "/examples"],
        ["--format", format],
        ["--index"],
        ["--output-directory", output.index],
        ["--pages-local-directory", output.pages],
        ["--pages-web-directory", "/public/examples/pages"],
        ["--playgrounds"],
        ["--screenshots"],
        ["--title", title],
        ["--verify", verify],
      ].flat(),
    ],
    { stdio: "inherit" },
  );
}

describe("generate-examples-index", function (): void {
  it("is executable built", function ({ expect }): void {
    expect(
      existsSync(executable),
      "The built executable has to be present for any of the following tests to pass.",
    ).toBe(true);
  });

  describe("working examples", function (): void {
    const output = prepareWorkplace();

    it(
      "generate index",
      function ({ expect }): void {
        const ret = generate({ output, type: "okay" });
        expect(
          ret,
          "The generate examples index executable should exit with zero status.",
        ).toHaveProperty("status", 0);
      },
      30 * 60 * 1000,
    );

    describe("verify index", function (): void {
      let $index: cheerio.CheerioAPI;

      function getNthExample(n: number): cheerio.Cheerio<Element> {
        return $index(".example-link").eq(n);
      }

      it("valid HTML", function ({ expect }): void {
        $index = cheerio.load(
          readFileSync(join(output.index, "index.html"), "utf-8"),
        );

        expect(
          $index("html").length,
          "The generated index should contain exactly one <html> element.",
        ).toBe(1);
        expect(
          $index("body").length,
          "The generated index should contain exactly one <body> element.",
        ).toBe(1);
      });

      it("title", function ({ expect }): void {
        expect($index("title").text()).toBe(title);
      });

      it("links", function ({ expect }): void {
        expect(
          $index(".example-link").length,
          `There should be ${nmExamples} links to examples.`,
        ).toBe(nmExamples);
      });

      describe("files", function (): void {
        it("JSFiddles", async function ({ expect }): Promise<void> {
          expect(
            await (
              await import("globby")
            ).globby(join(output.pages, "jsfiddle.*.html")),
            `There should be ${nmExamples} JSFiddle opener files.`,
          ).toHaveLength(nmExamples);
        });

        it("CodePens", async function ({ expect }): Promise<void> {
          expect(
            await (
              await import("globby")
            ).globby(join(output.pages, "codepen.*.html")),
            `There should be ${nmExamples} CodePen opener files.`,
          ).toHaveLength(nmExamples);
        });

        it("screenshots", async function ({ expect }): Promise<void> {
          expect(
            await (await import("globby")).globby(join(output.assets, "*.png")),
            `There should be ${nmExamples} screenshots.`,
          ).toHaveLength(nmExamples);
        });
      });

      describe.for(
        Array.from({ length: nmExamples })
          .fill(null)
          .map((_value, i): number => i + 1),
      )("example %i", function (n): void {
        const index = n - 1;

        it("thumbnail", function ({ expect }): void {
          expect(
            getNthExample(index).find(".example-image img").length,
            "There should be a screenshot of this example.",
          ).toBe(1);
        });

        it("JSFiddle", function ({ expect }): void {
          expect(
            getNthExample(index).find(".icon.jsfiddle").length,
            "There should be exactly 1 JSFiddle icon.",
          ).toBe(1);
        });

        it("CodePen", function ({ expect }): void {
          expect(
            getNthExample(index).find(".icon.codepen").length,
            "There should be exactly 1 CodePen icon.",
          ).toBe(1);
        });
      });
    });
  });

  describe("broken examples", function (): void {
    const output = prepareWorkplace();

    [
      { threshold: undefined, code: 3 },
      { threshold: 100, code: 3 },
      { threshold: 90, code: 3 },
      { threshold: 80, code: 0 },
      { threshold: 0, code: 0 },
    ].forEach(({ threshold, code }): void => {
      it(
        (threshold == null ? "default" : threshold + " %") +
          " threshold, 1 broken, 6 okay",
        function ({ expect }): void {
          const ret = generate({ output, type: "broken", threshold });

          expect(
            ret,
            `Exit code ${code} should be returned when verification ${
              code === 0 ? "succeeds" : "fails"
            }.`,
          ).toHaveProperty("status", code);
        },
        90 * 60 * 1000,
      );
    });
  });

  describe("snapshots", function (): void {
    describe.for(
      (["html", "md"] as const).flatMap((format) =>
        (["okay", "broken"] as const).map((type) => ({ format, type })),
      ),
    )("$type $format", function ({ format, type }): void {
      const output = prepareWorkplace();

      it(
        "generate",
        function ({ expect }): void {
          const ret = generate({ output, format, type });

          expect(
            ret,
            "The generate examples index executable should exit with the expected status.",
          ).toHaveProperty("status", type === "okay" ? 0 : 3);
        },
        30 * 60 * 1000,
      );

      it("directory structure", async function ({ expect }): Promise<void> {
        expect(
          (
            await (await import("globby")).globby("**/*", { cwd: output.dir })
          ).toSorted(),
        ).toMatchSnapshot();
      });

      it("file contents", async function ({ expect }): Promise<void> {
        for (const relativePath of await (
          await import("globby")
        ).globby(
          [
            "**/*",
            // Exclude images, test only text files.
            "!**/*.png",
          ],
          { cwd: output.dir },
        )) {
          expect(
            readFileSync(join(output.dir, relativePath), "utf-8"),
          ).toMatchSnapshot(relativePath);
        }
      });
    });
  });
});
