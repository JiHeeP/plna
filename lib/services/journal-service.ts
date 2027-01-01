import {
  writeDailyDiary,
  writeDailyJournal,
} from "@/lib/firebase/daily-record-writes";
import { recordDailyWriteAudit } from "@/lib/firebase/daily-write-audit";
import {
  findDiaryByDate,
  findJournalByDate,
  findWeeklyReflectionByWeek,
  saveWeeklyReflection,
} from "@/lib/repositories/journal-repo";

export async function getJournalForDate(date: string) {
  return findJournalByDate(date);
}

export async function upsertJournalWithAudit(input: {
  date: string;
  accomplishments?: string | null;
  to_improve?: string | null;
  went_well?: string | null;
}) {
  const { date, accomplishments, to_improve, went_well } = input;
  const metadata = {
    has_accomplishments: Boolean(accomplishments),
    has_went_well: Boolean(went_well),
    has_to_improve: Boolean(to_improve),
  };

  try {
    const data = await writeDailyJournal({
      date,
      accomplishments,
      to_improve,
      went_well,
    });

    await recordDailyWriteAudit({
      target: "journal",
      action: "upsert",
      status: "success",
      date,
      recordId: String(data.id),
      metadata,
    }).catch(() => undefined);

    return data;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await recordDailyWriteAudit({
      target: "journal",
      action: "upsert",
      status: "error",
      date,
      errorMessage: message,
      metadata,
    }).catch(() => undefined);
    throw error;
  }
}

export async function getDiaryForDate(date: string) {
  const row = await findDiaryByDate(date);
  if (!row) return null;

  return {
    id: String(row.id ?? ""),
    date: String(row.date ?? ""),
    content: String(row.content ?? ""),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export async function upsertDiary(date: string, content: string) {
  return writeDailyDiary({ date, content });
}

export async function getWeeklyReflection(week: string) {
  return findWeeklyReflectionByWeek(week);
}

export async function upsertWeeklyReflection(input: {
  week: string;
  went_well?: string;
  to_improve?: string;
}) {
  return saveWeeklyReflection({
    week: input.week,
    went_well: input.went_well ?? "",
    to_improve: input.to_improve ?? "",
  });
}
