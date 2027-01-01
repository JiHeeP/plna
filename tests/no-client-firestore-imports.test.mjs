import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "node:test";

const CLIENT_ROOTS = ["app", "components", "hooks"];
const EXTENSIONS = new Set([".ts", ".tsx"]);
const FORBIDDEN_CLIENT_IMPORT_PATTERNS = [
  /^@\/lib\/firebase\/client$/,
  /^@\/lib\/firebase\/server$/,
  /^@\/lib\/firebase\/firestore-store$/,
  /^@\/lib\/firebase\/daily-record-writes$/,
  /^@\/lib\/firebase\/daily-write-audit$/,
  /^@\/lib\/repositories(\/|$)/,
  /^@\/lib\/services(\/|$)/,
  /^@\/lib\/auth(\/|$)/,
  /^firebase-admin(\/|$)/,
];

async function collectSourceFiles(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error && error.code === "ENOENT") return [];
    throw error;
  }

  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);

      if (entry.isDirectory()) {
        // API routes are server-side transport layer.
        if (path === "app/api" || path.startsWith("app/api/")) return [];
        return collectSourceFiles(path);
      }

      if (entry.isFile() && EXTENSIONS.has(path.slice(path.lastIndexOf(".")))) {
        return [path];
      }

      return [];
    }),
  );

  return files.flat();
}

describe("presentation layer enforces strict server/data boundaries", () => {
  it("prevents client pages, components, and hooks from importing Firestore or server layers directly", async () => {
    const files = (await Promise.all(CLIENT_ROOTS.map(collectSourceFiles))).flat();
    const violations = [];
    const importRegex = /\bfrom\s+["']([^"']+)["']/g;

    await Promise.all(
      files.map(async (file) => {
        const source = await readFile(file, "utf8");
        let match;
        while ((match = importRegex.exec(source)) !== null) {
          const specifier = match[1];
          if (FORBIDDEN_CLIENT_IMPORT_PATTERNS.some((pattern) => pattern.test(specifier))) {
            violations.push(`${file} -> ${specifier}`);
          }
        }
      }),
    );

    violations.sort();
    assert.deepEqual(violations, []);
  });
});
