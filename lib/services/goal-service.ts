import { createClient } from "@/lib/firebase/server";
import { goalLinkDefaults, verifyGoalLinks, type GoalLinks } from "@/lib/goal-links";
import { NUMERIC_GOAL_IDS, NUMERIC_GOALS } from "@/lib/numeric-goals";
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
  const supabase = await createClient();
  const { data, error } = await supabase
    .from(table)
    .select("*")
    .eq(periodField, period)
    .order("sort_order")
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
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
  const supabase = await createClient();

  if (kind === "weekly" && input.links) {
    const linkError = await verifyGoalLinks(supabase, input.links);
    if (linkError) throw new GoalValidationError(linkError);
  }

  const { count } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq(periodField, input.period);

  const row: Record<string, unknown> = {
    [periodField]: input.period,
    text: input.text.trim(),
    pillar: input.pillar,
    sort_order: count ?? 0,
    ...(kind === "weekly" ? goalLinkDefaults(input.links ?? {}) : {}),
  };

  const { data, error } = await supabase
    .from(table)
    .insert(row)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function updatePeriodGoal(
  kind: PeriodGoalKind,
  id: string,
  updates: Record<string, unknown>,
) {
  const { table } = PERIOD_GOAL_CONFIG[kind];
  const supabase = await createClient();

  if (kind === "weekly") {
    const linkError = await verifyGoalLinks(supabase, updates as GoalLinks);
    if (linkError) throw new GoalValidationError(linkError);
  }

  const { error } = await supabase
    .from(table)
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw new Error(error.message);
}

export async function deletePeriodGoal(kind: PeriodGoalKind, id: string) {
  const { table } = PERIOD_GOAL_CONFIG[kind];
  const supabase = await createClient();
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function reorderPillarGoals(
  table: "quarterly_goals" | "sub_goals",
  items: Array<{ id: string; pillar: string; sort_order: number }>,
) {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { error } = await supabase.updateMany(
    table,
    items.map((item) => ({
      id: String(item.id),
      data: { pillar: item.pillar, sort_order: item.sort_order, updated_at: now },
    })),
  );
  if (error) throw new Error(error.message);
}

export async function listSubGoals() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sub_goals")
    .select("*")
    .eq("is_active", true)
    .order("pillar")
    .order("sort_order")
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createSubGoal(input: {
  pillar: string;
  name: string;
  rest?: Record<string, unknown>;
}) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("sub_goals")
    .select("id", { count: "exact", head: true })
    .eq("pillar", input.pillar)
    .eq("is_active", true);

  const { data, error } = await supabase
    .from("sub_goals")
    .insert({
      pillar: input.pillar,
      name: input.name.trim(),
      sort_order: count ?? 0,
      ...(input.rest ?? {}),
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function updateSubGoal(id: string, updates: Record<string, unknown>) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("sub_goals")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw new Error(error.message);
}

export async function deactivateSubGoal(id: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("sub_goals")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw new Error(error.message);
}

export async function getGoalsOverview() {
  const supabase = await createClient();
  const [logs, topics, subGoals] = await Promise.all([
    // 현재 쓰는 수치 목표의 기록만 읽는다(예전 목표 기록까지 전부 읽지 않게).
    supabase.from("numeric_logs").select("*").in("target_id", [...NUMERIC_GOAL_IDS]).order("date"),
    // 개수만 필요하므로 문서를 읽지 않고 집계로 센다.
    supabase.from("conversation_topics").select("id", { count: "exact", head: true }),
    supabase.from("sub_goals").select("*").eq("is_active", true).order("pillar").order("sort_order"),
  ]);

  return {
    targets: NUMERIC_GOALS,
    logs: (logs.data ?? []).filter((l: Record<string, unknown>) =>
      NUMERIC_GOAL_IDS.has(String(l.target_id)),
    ),
    topicCount: topics.count ?? 0,
    subGoals: subGoals.data ?? [],
  };
}

export async function createNumericLog(input: {
  targetId: string;
  date: string;
  value: number;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("numeric_logs")
    .insert({
      target_id: input.targetId,
      date: input.date,
      value: input.value,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}
