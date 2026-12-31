import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { fileSync, setGracefulCleanup } from "tmp";

setGracefulCleanup();

interface PackageInfo {
  id: string;
  name: string;
  version: string;
  size: number;
  unpackedSize: number;
  shasum: string;
  integrity: string;
  filename: string;
  files: FileInfo[];
  entryCount: number;
  bundled: string[];
}

interface FileInfo {
  path: string;
  size: number;
  mode: number;
}

const PACK_CMD = [
  "npm",
  "pack",
  // Don't create any package, we just need to see what would be packed.
  "--dry-run",
  // Prevents things like Husky from outputting to stdout, we don't need them
  // here anyway.
  "--ignore-scripts",
  // JSON is easier to parse and more stable between npm versions.
  "--json",
];

/**
 * @param textOrLines
 * @param message
 */
function logStderr(textOrLines: unknown, message: string): never {
  console.group('"npm pack" output');
  console.error(textOrLines);
  console.groupEnd();

  throw new Error(message);
}

/**
 *
 */
function runNpmPack(): PackageInfo[] {
  const tmpFile = fileSync();
  let stdout: string;

  try {
    // Keep the full output on disk. Pass the open descriptor so the shell
    // doesn't have to reopen the file on Windows or parse its path.
    execSync(PACK_CMD.join(" "), {
      stdio: ["ignore", tmpFile.fd, "pipe"],
      env: {
        ...process.env,
        LC_ALL: "C",
        NODE_ENV: "production",
      },
    });
    stdout = readFileSync(tmpFile.name, "utf-8");
  } finally {
    tmpFile.removeCallback();
  }

  try {
    const npmPackData:
      // npm v12+
      | Record<string, PackageInfo[]>
      // npm v11-
      | PackageInfo[] = JSON.parse(stdout);
    if (Array.isArray(npmPackData)) {
      return npmPackData;
    } else {
      return Object.values(npmPackData).flat(1);
    }
  } catch (error) {
    logStderr(
      { error, stdout, stdoutTail: stdout.slice(-200) },
      'Failed to parse "npm pack" JSON output.',
    );
  }
}

/**
 * @param lines
 * @param packageInfo
 */
function extractFiles(
  packageInfo: PackageInfo,
): Record<string, Record<string, unknown>> {
  const files = packageInfo.files.map(
    ({ path, size }): [string, Record<string, unknown>] => [
      path,
      { empty: size === 0 },
    ],
  );

  if (files.length === 0) {
    logStderr(packageInfo, 'No files found in "npm pack" output.');
  }

  return Object.fromEntries(files);
}

/**
 * @param lines
 * @param packageInfo
 */
function extractName(packageInfo: PackageInfo): string {
  const name = packageInfo.name;

  if (name == null) {
    logStderr(
      packageInfo,
      'Can\'t find the name of the package in "npm pack" output.',
    );
  }

  return name.replace(/^npm notice name: */, "");
}

/**
 *
 */
export function inspectNpmPack(): {
  name: string;
  files: Record<string, Record<string, unknown>>;
} {
  const [packageInfo, ...unexpectedExtras] = runNpmPack();

  if (packageInfo == null) {
    logStderr(
      [packageInfo, ...unexpectedExtras],
      'There was no output from "npm pack".',
    );
  }

  if (unexpectedExtras.length !== 0) {
    logStderr(
      [packageInfo, ...unexpectedExtras],
      'Can\'t process the output of "npm pack" if there are multiple packages.',
    );
  }

  const files = extractFiles(packageInfo);
  const name = extractName(packageInfo);

  return {
    name,
    files,
  };
}
