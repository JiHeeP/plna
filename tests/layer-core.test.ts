import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { verifyTokenRequest } from "../lib/auth/token-guard";
import {
  currentMonthInAppTimeZone,
  currentQuarterInAppTimeZone,
  currentWeekInAppTimeZone,
  dateStringInTimeZone,
  isDateString,
  isMonthString,
  isQuarterString,
  isWeekString,
  quarterStringFromDate,
  shiftDateString,
  toDateString,
} from "../lib/domain/date";
import {
  normalizeFromFirestore,
  rowFromFirestoreDoc,
  sanitizeForFirestore,
} from "../lib/firebase/normalize";
import {
  createQuotaAwareCache,
  isQuotaExceededError,
} from "../lib/firebase/quota-cache";

describe("domain date utilities", () => {
  it("validates date, week, month, and quarter strings strictly", () => {
    assert.equal(isDateString("2026-02-28"), true);
    assert.equal(isDateString("2026-02-30"), false);
    assert.equal(isWeekString("2026-W09"), true);
    assert.equal(isWeekString("2026-09"), false);
    assert.equal(isMonthString("2026-12"), true);
    assert.equal(isMonthString("2026-13"), false);
    assert.equal(isQuarterString("2026-Q4"), true);
    assert.equal(isQuarterString("2026-Q5"), false);
  });

  it("computes KST dates, shifted dates, and period strings consistently", () => {
    const utcEvening = new Date("2026-03-31T16:00:00.000Z"); // 2026-04-01 01:00 KST
    assert.equal(dateStringInTimeZone(utcEvening, "Asia/Seoul"), "2026-04-01");
    assert.equal(shiftDateString("2026-04-01", -1), "2026-03-31");
    assert.equal(quarterStringFromDate("2026-04-01"), "2026-Q2");
    assert.equal(currentMonthInAppTimeZone(utcEvening), "2026-04");
    assert.equal(currentQuarterInAppTimeZone(utcEvening), "2026-Q2");
    assert.equal(currentWeekInAppTimeZone(utcEvening), "2026-W14");
    assert.equal(toDateString(new Date(2026, 3, 1)), "2026-04-01");
  });
});

describe("unified token auth guard", () => {
  it("returns 503 when expected token is missing", () => {
    const req = new Request("https://plna.test/api/test");
    const res = verifyTokenRequest(req, {
      expected: null,
      disabledMessage: "disabled",
      invalidMessage: "invalid",
    });
    assert.deepEqual(res, { ok: false, status: 503, message: "disabled" });
  });

  it("enforces Bearer-only when allowQuery is false", () => {
    const queryReq = new Request("https://plna.test/api/test?token=secret");
    const res = verifyTokenRequest(queryReq, {
      expected: "secret",
      allowQuery: false,
      disabledMessage: "disabled",
      invalidMessage: "invalid",
    });
    assert.deepEqual(res, { ok: false, status: 401, message: "invalid" });

    const bearerReq = new Request("https://plna.test/api/test", {
      headers: { Authorization: "Bearer secret" },
    });
    assert.deepEqual(
      verifyTokenRequest(bearerReq, {
        expected: "secret",
        allowQuery: false,
        disabledMessage: "disabled",
        invalidMessage: "invalid",
      }),
      { ok: true, via: "header" },
    );
  });

  it("supports query tokens when allowQuery is true", () => {
    const queryReq = new Request("https://plna.test/api/test?token=secret");
    assert.deepEqual(
      verifyTokenRequest(queryReq, {
        expected: "secret",
        allowQuery: true,
        disabledMessage: "disabled",
        invalidMessage: "invalid",
      }),
      { ok: true, via: "query" },
    );
  });
});

describe("firestore normalization and quota-aware cache", () => {
  it("normalizes Timestamp-like date fields and strips undefined values", () => {
    const timestamp = { toDate: () => new Date("2026-07-02T12:34:56.000Z") };
    const row = rowFromFirestoreDoc({
      id: "doc-1",
      data: () => ({ date: timestamp, created_at: timestamp, nested: { deadline: timestamp } }),
    });
    assert.deepEqual(row, {
      id: "doc-1",
      date: "2026-07-02",
      created_at: "2026-07-02T12:34:56.000Z",
      nested: { deadline: "2026-07-02" },
    });
    assert.deepEqual(sanitizeForFirestore({ a: 1, b: undefined, c: { d: undefined, e: 2 } }), {
      a: 1,
      c: { e: 2 },
    });
    assert.equal(normalizeFromFirestore("plain"), "plain");
  });

  it("caches entries with TTL and tracks quota cooldown state", () => {
    let ttl = 5_000;
    const cache = createQuotaAwareCache<string>({ ttlMs: () => ttl, cooldownMs: 10_000 });
    cache.set("k1", "v1", 1_000);

    assert.equal(cache.get("k1", 3_000), "v1");
    assert.equal(cache.get("k1", 6_001), null);
    assert.equal(cache.getStale("k1"), "v1");

    assert.equal(cache.isInCooldown(1_000), false);
    cache.markQuotaExceeded(1_000);
    assert.equal(cache.isInCooldown(5_000), true);
    assert.equal(cache.cooldownUntil(), 11_000);
    assert.equal(cache.isInCooldown(11_001), false);

    ttl = 0;
    cache.set("k1", "v2", 12_000);
    assert.equal(cache.getStale("k1"), null);

    assert.equal(isQuotaExceededError(new Error("8 RESOURCE_EXHAUSTED: Quota exceeded")), true);
    assert.equal(isQuotaExceededError(new Error("permission denied")), false);
  });
});
