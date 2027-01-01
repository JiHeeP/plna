import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "node:test";

const CLIENT_ROOTS = ["app", "components", "hooks"];
const DOMAIN_ROOTS = ["lib/domain"];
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

const FORBIDDEN_DOMAIN_IMPORT_PATTERNS = [
  /^next(\/|$)/,
  /^react$/,
  /^firebase-admin(\/|$)/,
  /^firebase(\/|$)/,
  /^@\/lib\/firebase(\/|$)/,
  /^@\/lib\/repositories(\/|$)/,
  /^@\/lib\/services(\/|$)/,
  /^@\/lib\/auth(\/|$)/,
];

async function collectSourceFiles(directory, skipApi = false) {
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
        if (skipApi && (path === "app/api" || path.startsWith("app/api/"))) return [];
        return collectSourceFiles(path, skipApi);
      }

      if (entry.isFile() && EXTENSIONS.has(path.slice(path.lastIndexOf(".")))) {
        return [path];
      }

      return [];
    }),
  );

  return files.flat();
}

async function findViolations(files, forbiddenPatterns) {
  const violations = [];
  const importRegex = /\bfrom\s+["']([^"']+)["']/g;

  await Promise.all(
    files.map(async (file) => {
      const source = await readFile(file, "utf8");
      let match;
      while ((match = importRegex.exec(source)) !== null) {
        const specifier = match[1];
        if (forbiddenPatterns.some((pattern) => pattern.test(specifier))) {
          violations.push(`${file} -> ${specifier}`);
        }
      }
    }),
  );

  violations.sort();
  return violations;
}

describe("architectural layer boundaries", () => {
  it("prevents presentation layer from importing Firestore or server layers directly", async () => {
    const files = (await Promise.all(CLIENT_ROOTS.map((root) => collectSourceFiles(root, true)))).flat();
    const violations = await findViolations(files, FORBIDDEN_CLIENT_IMPORT_PATTERNS);
    assert.deepEqual(violations, []);
  });

  it("keeps pure domain layer free of framework, browser, and database dependencies", async () => {
    const files = (await Promise.all(DOMAIN_ROOTS.map((root) => collectSourceFiles(root, false)))).flat();
    const violations = await findViolations(files, FORBIDDEN_DOMAIN_IMPORT_PATTERNS);
    assert.deepEqual(violations, []);
  });
});
