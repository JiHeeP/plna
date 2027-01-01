import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseGoalUpdate, verifyGoalLinks } from "../lib/goal-links";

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
