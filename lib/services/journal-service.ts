import { getFirestore, type DocumentData } from "firebase-admin/firestore";

import {
  dailyDiaryDocId,
  writeDailyDiary,
  writeDailyJournal,
} from "@/lib/firebase/daily-record-writes";
import { recordDailyWriteAudit } from "@/lib/firebase/daily-write-audit";
import { createClient, getFirebaseAdminApp } from "@/lib/firebase/server";

function normalizeDiaryRow(data: DocumentData | undefined) {
  if (!data) return null;

  return {
    id: String(data.id ?? ""),
    date: String(data.date ?? ""),
    content: String(data.content ?? ""),
    created_at: String(data.created_at ?? ""),
    updated_at: String(data.updated_at ?? ""),
  };
}

export async function getJournalForDate(date: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_journals")
    .select("*")
    .eq("date", date)
    .single();

  if (error && error.code !== "PGRST116") {
    throw new Error(error.message);
  }

  return data || null;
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
  const db = getFirestore(getFirebaseAdminApp());
  const snapshot = await db.collection("daily_diaries").doc(dailyDiaryDocId(date)).get();
  return normalizeDiaryRow(snapshot.data());
}

export async function upsertDiary(date: string, content: string) {
  return writeDailyDiary({ date, content });
}

export async function getWeeklyReflection(week: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("weekly_reflections")
    .select("*")
    .eq("week", week)
    .single();

  if (error && error.code !== "PGRST116") {
    throw new Error(error.message);
  }

  return data || null;
}

export async function upsertWeeklyReflection(input: {
  week: string;
  went_well?: string;
  to_improve?: string;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("weekly_reflections")
    .upsert(
      {
        week: input.week,
        went_well: input.went_well ?? "",
        to_improve: input.to_improve ?? "",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "week" },
    )
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}
