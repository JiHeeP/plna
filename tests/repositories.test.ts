import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Firestore } from "firebase-admin/firestore";

import {
  countPeriodGoals,
  findPeriodGoals,
  insertPeriodGoal,
  verifyGoalLinkIds,
} from "../lib/repositories/goals-repo";
import {
  findHabitLogsByDateRange,
  findHabits,
  insertHabit,
  softDeleteHabit,
  updateHabitOrder,
} from "../lib/repositories/habits-repo";
import {
  findWeeklyReflectionByWeek,
  saveWeeklyReflection,
} from "../lib/repositories/journal-repo";

function createFakeFirestore() {
  const store = new Map<string, Map<string, Record<string, unknown>>>();
  let seq = 1;
  const whereLog: Array<{ collection: string; field: string; op: string; value: unknown }> = [];

  function table(name: string) {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name)!;
  }

  function matches(row: Record<string, unknown>, field: string, op: string, value: unknown) {
    const v = row[field];
    switch (op) {
      case "==":
        return v === value;
      case ">=":
        return String(v ?? "") >= String(value ?? "");
      case "<=":
        return String(v ?? "") <= String(value ?? "");
      case "<":
        return String(v ?? "") < String(value ?? "");
      case "in":
        return Array.isArray(value) && value.includes(v);
      default:
        return true;
    }
  }

  const db = {
    collection(name: string) {
      const rows = table(name);
      const makeQuery = (
        filters: Array<{ field: string; op: string; value: unknown }> = [],
        rowLimit: number | null = null,
      ) => ({
        where(field: string, op: string, value: unknown) {
          whereLog.push({ collection: name, field, op, value });
          return makeQuery([...filters, { field, op, value }], rowLimit);
        },
        limit(count: number) {
          return makeQuery(filters, count);
        },
        async get() {
          const matched = [...rows.entries()]
            .filter(([, row]) => filters.every((f) => matches(row, f.field, f.op, f.value)))
            .slice(0, rowLimit ?? undefined);
          return {
            empty: matched.length === 0,
            docs: matched.map(([id, row]) => ({
              id,
              data: () => ({ ...row }),
            })),
          };
        },
        count() {
          return {
            async get() {
              const matched = [...rows.entries()].filter(([, row]) =>
                filters.every((f) => matches(row, f.field, f.op, f.value)),
              );
              return { data: () => ({ count: matched.length }) };
            },
          };
        },
      });

      return {
        ...makeQuery(),
        doc(explicitId?: string) {
          const id = explicitId || `auto_${seq++}`;
          return {
            id,
            __collection: name,
            async get() {
              const data = rows.get(id);
              return {
                id,
                exists: Boolean(data),
                data: () => (data ? { ...data } : undefined),
              };
            },
            async set(data: Record<string, unknown>, options?: { merge?: boolean }) {
              const prev = options?.merge ? rows.get(id) ?? {} : {};
              rows.set(id, { ...prev, ...data });
            },
            async delete() {
              rows.delete(id);
            },
          };
        },
      };
    },
    batch() {
      const ops: Array<() => void> = [];
      return {
        update(ref: { id: string; __collection: string }, data: Record<string, unknown>) {
          ops.push(() => {
            const rows = table(ref.__collection);
            if (!rows.has(ref.id)) throw new Error(`NOT_FOUND: ${ref.id}`);
            rows.set(ref.id, { ...rows.get(ref.id), ...data });
          });
        },
        async commit() {
          for (const op of ops) op();
        },
      };
    },
  };

  return { db: db as unknown as Firestore, store, whereLog };
}

describe("typed Firestore repositories", () => {
  it("handles habit creation, sorting, reordering, and soft deletion", async () => {
    const { db } = createFakeFirestore();
    const h1 = await insertHabit({ name: "운동", name_en: "workout", category: "health", sort_order: 2 }, db);
    const h2 = await insertHabit({ name: "독서", name_en: "read", category: "identity", sort_order: 1 }, db);

    const active = await findHabits({ activeOnly: true, db });
    assert.deepEqual(active.map((h) => h.id), [h2.id, h1.id]);

    await updateHabitOrder([h1.id, h2.id], db);
    const reordered = await findHabits({ activeOnly: true, db });
    assert.deepEqual(reordered.map((h) => h.id), [h1.id, h2.id]);

    await softDeleteHabit(h2.id, db);
    const remaining = await findHabits({ activeOnly: true, db });
    assert.deepEqual(remaining.map((h) => h.id), [h1.id]);
  });

  it("avoids composite Firestore index on habit_logs date range queries", async () => {
    const { db, store, whereLog } = createFakeFirestore();
    store.set(
      "habit_logs",
      new Map([
        ["l1", { id: "l1", habit_id: "h1", date: "2026-07-01", completed: true }],
        ["l2", { id: "l2", habit_id: "h1", date: "2026-07-02", completed: false }],
        ["l3", { id: "l3", habit_id: "h1", date: "2026-07-05", completed: true }],
      ]),
    );

    const logs = await findHabitLogsByDateRange({
      start: "2026-07-01",
      end: "2026-07-03",
      completedOnly: true,
      db,
    });
    assert.deepEqual(logs.map((l) => l.id), ["l1"]);
    // Ensure only date filters were pushed to Firestore (no composite completed+date query)
    assert.equal(
      whereLog.some((w) => w.collection === "habit_logs" && w.field === "completed"),
      false,
    );
  });

  it("creates, counts, lists, and verifies links for period goals", async () => {
    const { db } = createFakeFirestore();
    const monthly = await insertPeriodGoal(
      "monthly_goals",
      { month: "2026-07", text: "월 목표", pillar: "career", sort_order: 0 },
      db,
    );
    await insertPeriodGoal(
      "weekly_goals",
      { week: "2026-W27", text: "주 목표", pillar: "career", monthly_goal_id: monthly.id, sort_order: 0 },
      db,
    );

    assert.equal(await countPeriodGoals("weekly_goals", "week", "2026-W27", db), 1);
    const weekly = await findPeriodGoals("weekly_goals", "week", "2026-W27", db);
    assert.equal(weekly.length, 1);
    assert.equal(weekly[0].completed, false);

    assert.equal(await verifyGoalLinkIds({ monthly_goal_id: monthly.id }, db), null);
    assert.match(
      String(await verifyGoalLinkIds({ monthly_goal_id: "missing_id" }, db)),
      /찾을 수 없습니다/,
    );
  });

  it("upserts weekly reflections in place without creating duplicates", async () => {
    const { db, store } = createFakeFirestore();
    const created = await saveWeeklyReflection(
      { week: "2026-W27", went_well: "good", to_improve: "more sleep" },
      db,
    );
    const updated = await saveWeeklyReflection(
      { week: "2026-W27", went_well: "better", to_improve: "focus" },
      db,
    );

    assert.equal(created.id, updated.id);
    assert.equal(store.get("weekly_reflections")?.size, 1);
    const loaded = await findWeeklyReflectionByWeek("2026-W27", db);
    assert.equal(loaded?.went_well, "better");
  });
});
