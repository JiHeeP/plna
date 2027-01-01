import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { monthForWeek, parseGoalUpdate, quarterForWeek, verifyGoalLinks } from "../lib/goal-links";

function createLinkLookupStub(tables: Record<string, Array<{ id: string }>>) {
  return {
    from(collectionName: string) {
      return {
        select() {
          return {
            async eq(_field: string, value: unknown) {
              const rows = (tables[collectionName] ?? []).filter((row) => row.id === value);
              return { data: rows, error: null };
            },
          };
        },
      };
    },
  };
}

describe("parseGoalUpdate", () => {
  it("keeps only allowed fields", () => {
    assert.deepEqual(
      parseGoalUpdate({ id: "g1", text: " 새 문구 ", week: "2026-W01", created_at: "x", sort_order: 2 }),
      { ok: true, value: { id: "g1", updates: { text: "새 문구", sort_order: 2 } } },
    );
  });

  it("ignores link fields unless allowed", () => {
    assert.equal(parseGoalUpdate({ id: "g1", monthly_goal_id: "m1" }).ok, false);
    assert.deepEqual(parseGoalUpdate({ id: "g1", monthly_goal_id: "m1" }, { allowLinks: true }), {
      ok: true,
      value: { id: "g1", updates: { monthly_goal_id: "m1" } },
    });
  });

  it("rejects bad values", () => {
    assert.equal(parseGoalUpdate({ text: "a" }).ok, false);
    assert.equal(parseGoalUpdate({ id: "g1", completed: "yes" }).ok, false);
    assert.equal(parseGoalUpdate({ id: "g1", pillar: "general" }).ok, false);
    assert.equal(parseGoalUpdate({ id: "g1", text: "  " }).ok, false);
    assert.equal(parseGoalUpdate({ id: "g1", sort_order: "x" }).ok, false);
  });
});

describe("verifyGoalLinks", () => {
  const client = createLinkLookupStub({
    monthly_goals: [{ id: "m1" }],
    quarterly_goals: [{ id: "q1" }],
  });

  it("passes for existing goals, null and unrelated fields", async () => {
    assert.equal(await verifyGoalLinks(client, { monthly_goal_id: "m1", quarterly_goal_id: "q1" }), null);
    assert.equal(await verifyGoalLinks(client, { monthly_goal_id: null }), null);
    assert.equal(await verifyGoalLinks(client, { text: "x" } as never), null);
  });

  it("fails for a missing goal", async () => {
    assert.match(String(await verifyGoalLinks(client, { monthly_goal_id: "nope" })), /찾을 수 없습니다/);
    assert.match(String(await verifyGoalLinks(client, { quarterly_goal_id: "m1" })), /찾을 수 없습니다/);
  });
});

it("monthForWeek / quarterForWeek use the month that holds the week's Thursday", () => {
  // 2026-W47: 11/16(월) ~ 11/22(일)
  assert.equal(monthForWeek("2026-W47"), "2026-11");
  assert.equal(quarterForWeek("2026-W47"), "2026-Q4");
  // 2026-W40: 9/28(월) ~ 10/4(일), 목요일 10/1 → 10월·4분기
  assert.equal(monthForWeek("2026-W40"), "2026-10");
  assert.equal(quarterForWeek("2026-W40"), "2026-Q4");
  // 2026-W27: 6/29(월) ~ 7/5(일), 목요일 7/2 → 7월·3분기
  assert.equal(monthForWeek("2026-W27"), "2026-07");
  // 2026-W53: 12/28 ~ 1/3, 목요일 12/31 → 2026-12
  assert.equal(monthForWeek("2026-W53"), "2026-12");
  assert.equal(monthForWeek("bad"), null);
  assert.equal(quarterForWeek(""), null);
});
