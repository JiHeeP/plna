import type {
  DailyDiary,
  DailyHabit,
  DailyJournal,
  DailyTodo,
  HabitWithLog,
  Pillar,
  WeeklyGoal,
} from "@/lib/types";
import type { TodoCategory } from "@/lib/todo-category";

/**
 * 브라우저 전용 API 클라이언트 어댑터.
 *
 * UI 컴포넌트와 React 훅은 `/api/*` URL·HTTP 메서드·JSON 직렬화 세부사항을
 * 직접 알지 않고 이 모듈을 통해서만 서버와 통신한다.
 */

async function expectOk<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function fetchTodosByDate(date: string): Promise<DailyTodo[]> {
  const response = await fetch(`/api/todos?date=${encodeURIComponent(date)}`, {
    cache: "no-store",
  });
  return expectOk<DailyTodo[]>(response);
}

export async function createTodoRequest(payload: {
  id: string;
  date: string;
  text: string;
  category: TodoCategory;
  pillar: Pillar | null;
  sort_order: number;
}): Promise<DailyTodo> {
  const response = await fetch("/api/todos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return expectOk<DailyTodo>(response);
}

export async function patchTodoRequest(payload: {
  id: string;
  date: string;
  completed?: boolean;
  text?: string;
  category?: TodoCategory;
  pillar?: Pillar | null;
  sort_order?: number;
}): Promise<void> {
  const response = await fetch("/api/todos", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

export async function deleteTodoRequest(id: string, date: string): Promise<void> {
  const response = await fetch(
    `/api/todos?id=${encodeURIComponent(id)}&date=${encodeURIComponent(date)}`,
    { method: "DELETE" },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

export async function fetchHabitsByDate(date: string): Promise<HabitWithLog[]> {
  const response = await fetch(`/api/habits?date=${encodeURIComponent(date)}`, {
    cache: "no-store",
  });
  return expectOk<HabitWithLog[]>(response);
}

export async function toggleHabitLogRequest(payload: {
  habit_id: string;
  date: string;
  completed: boolean;
}): Promise<void> {
  const response = await fetch("/api/habits", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

export async function createHabitRequest(payload: {
  name: string;
  category: string;
}): Promise<DailyHabit> {
  const response = await fetch("/api/habits", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return expectOk<DailyHabit>(response);
}

export async function deleteHabitRequest(id: string): Promise<void> {
  const response = await fetch(`/api/habits?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

export async function reorderHabitsRequest(order: string[]): Promise<void> {
  const response = await fetch("/api/habits", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ order }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

export async function fetchJournalByDate(date: string): Promise<DailyJournal | null> {
  const response = await fetch(`/api/journal?date=${encodeURIComponent(date)}`, {
    cache: "no-store",
  });
  return expectOk<DailyJournal | null>(response);
}

export async function saveJournalRequest(payload: {
  date: string;
  accomplishments: string;
  to_improve: string;
  went_well: string;
}): Promise<void> {
  const response = await fetch("/api/journal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

export async function fetchDiaryByDate(date: string): Promise<DailyDiary | null> {
  const response = await fetch(`/api/diary?date=${encodeURIComponent(date)}`, {
    cache: "no-store",
  });
  return expectOk<DailyDiary | null>(response);
}

export async function saveDiaryRequest(payload: {
  date: string;
  content: string;
}): Promise<void> {
  const response = await fetch("/api/diary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

export interface DashboardTodoSummary {
  id: string;
  text: string;
  completed: boolean;
  pillar?: Pillar | null;
}

export interface DashboardDailyData {
  date: string;
  habitRate: number;
  habitCompleted: number;
  habitTotal: number;
  todoCompleted: number;
  todoTotal: number;
  todos: DashboardTodoSummary[];
  accomplishments: string;
  went_well: string;
  to_improve: string;
}

export interface DashboardWarning {
  source: string;
  message: string;
}

export interface WeeklyDashboardResponse {
  week: string;
  dailyData: DashboardDailyData[];
  weeklyGoals: WeeklyGoal[];
  reflection: { went_well: string; to_improve: string } | null;
  warnings?: DashboardWarning[];
}

export async function fetchWeeklyDashboard(week: string | null): Promise<{
  ok: boolean;
  status: number;
  data: WeeklyDashboardResponse | null;
  error: { message: string; source?: string; status: number } | null;
}> {
  const res = await fetch(
    week ? `/api/weekly-dashboard?week=${encodeURIComponent(week)}` : "/api/weekly-dashboard",
    { cache: "no-store" },
  );
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: {
        message: typeof json?.error === "string" ? json.error : `HTTP ${res.status}`,
        source: typeof json?.source === "string" ? json.source : undefined,
        status: res.status,
      },
    };
  }
  return {
    ok: true,
    status: res.status,
    data: json as WeeklyDashboardResponse,
    error: null,
  };
}

export async function saveWeeklyReflectionRequest(payload: {
  week: string;
  went_well: string;
  to_improve: string;
}): Promise<void> {
  const res = await fetch("/api/weekly-reflections", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}
