import { goalLinkDefaults, type GoalLinks } from "@/lib/goal-links";
import { NUMERIC_GOAL_IDS, NUMERIC_GOALS } from "@/lib/numeric-goals";
import { countTopics } from "@/lib/repositories/conversations-repo";
import {
  batchReorderPillarGoals,
  countActiveSubGoalsByPillar,
  countPeriodGoals,
  deletePeriodGoalDoc,
  findActiveSubGoals,
  findNumericLogsByTargetIds,
  findPeriodGoals,
  insertNumericLog,
  insertPeriodGoal,
  insertSubGoal,
  updatePeriodGoalDoc,
  updateSubGoalDoc,
  verifyGoalLinkIds,
} from "@/lib/repositories/goals-repo";
import type { Pillar } from "@/lib/types";

export type PeriodGoalKind = "weekly" | "monthly" | "quarterly";

const PERIOD_GOAL_CONFIG = {
  weekly: { table: "weekly_goals", periodField: "week" },
  monthly: { table: "monthly_goals", periodField: "month" },
  quarterly: { table: "quarterly_goals", periodField: "quarter" },
} as const;

export class GoalValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GoalValidationError";
  }
}

export async function listPeriodGoals(kind: PeriodGoalKind, period: string) {
  const { table, periodField } = PERIOD_GOAL_CONFIG[kind];
  return findPeriodGoals(table, periodField, period);
}

export async function createPeriodGoal(
  kind: PeriodGoalKind,
  input: {
    period: string;
    text: string;
    pillar: Pillar | string;
    links?: GoalLinks;
  },
) {
  const { table, periodField } = PERIOD_GOAL_CONFIG[kind];

  if (kind === "weekly" && input.links) {
    const linkError = await verifyGoalLinkIds(input.links);
    if (linkError) throw new GoalValidationError(linkError);
  }

  const count = await countPeriodGoals(table, periodField, input.period);

  return insertPeriodGoal(table, {
    [periodField]: input.period,
    text: input.text.trim(),
    pillar: input.pillar,
    sort_order: count,
    ...(kind === "weekly" ? goalLinkDefaults(input.links ?? {}) : {}),
  });
}

export async function updatePeriodGoal(
  kind: PeriodGoalKind,
  id: string,
  updates: Record<string, unknown>,
) {
  const { table } = PERIOD_GOAL_CONFIG[kind];

  if (kind === "weekly") {
    const linkError = await verifyGoalLinkIds(updates as GoalLinks);
    if (linkError) throw new GoalValidationError(linkError);
  }

  await updatePeriodGoalDoc(table, id, updates);
}

export async function deletePeriodGoal(kind: PeriodGoalKind, id: string) {
  const { table } = PERIOD_GOAL_CONFIG[kind];
  await deletePeriodGoalDoc(table, id);
}

export async function reorderPillarGoals(
  table: "quarterly_goals" | "sub_goals",
  items: Array<{ id: string; pillar: string; sort_order: number }>,
) {
  await batchReorderPillarGoals(table, items);
}

export async function listSubGoals() {
  return findActiveSubGoals();
}

export async function createSubGoal(input: {
  pillar: string;
  name: string;
  rest?: Record<string, unknown>;
}) {
  const count = await countActiveSubGoalsByPillar(input.pillar);
  return insertSubGoal({
    pillar: input.pillar,
    name: input.name.trim(),
    sort_order: count,
    ...(input.rest ?? {}),
  });
}

export async function updateSubGoal(id: string, updates: Record<string, unknown>) {
  await updateSubGoalDoc(id, updates);
}

export async function deactivateSubGoal(id: string) {
  await updateSubGoalDoc(id, { is_active: false });
}

export async function getGoalsOverview() {
  const [logs, topicCount, subGoals] = await Promise.all([
    findNumericLogsByTargetIds([...NUMERIC_GOAL_IDS]),
    countTopics(),
    findActiveSubGoals(),
  ]);

  return {
    targets: NUMERIC_GOALS,
    logs: logs.filter((l) => NUMERIC_GOAL_IDS.has(String(l.target_id))),
    topicCount,
    subGoals,
  };
}

export async function createNumericLog(input: {
  targetId: string;
  date: string;
  value: number;
}) {
  return insertNumericLog({
    target_id: input.targetId,
    date: input.date,
    value: input.value,
  });
}
