"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  fetchDiaryByDate,
  fetchJournalByDate,
  saveDiaryRequest,
  saveJournalRequest,
} from "@/lib/client/daily-api";
import { LOCAL_DAILY_BACKUP_CHANGED_EVENT } from "@/lib/local-daily-backup";
import { toDateString } from "@/lib/utils";

export type JournalForm = {
  accomplishments: string;
  to_improve: string;
  went_well: string;
};

const EMPTY_JOURNAL_FORM: JournalForm = {
  accomplishments: "",
  to_improve: "",
  went_well: "",
};

function parseStoredJournal(saved: string): JournalForm | null {
  try {
    const parsed = JSON.parse(saved) as Partial<JournalForm>;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      accomplishments: typeof parsed.accomplishments === "string" ? parsed.accomplishments : "",
      to_improve: typeof parsed.to_improve === "string" ? parsed.to_improve : "",
      went_well: typeof parsed.went_well === "string" ? parsed.went_well : "",
    };
  } catch {
    return null;
  }
}

export function useDailyJournal(date?: string) {
  const [journalForm, setJournalForm] = useState<JournalForm>(EMPTY_JOURNAL_FORM);
  const [diaryContent, setDiaryContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [useJournalLocal, setUseJournalLocal] = useState(false);
  const [useDiaryLocal, setUseDiaryLocal] = useState(false);
  const [journalSaving, setJournalSaving] = useState(false);
  const [diarySaving, setDiarySaving] = useState(false);
  const [journalSaveStatus, setJournalSaveStatus] = useState<"idle" | "saved" | "error">("idle");
  const [diarySaveStatus, setDiarySaveStatus] = useState<"idle" | "saved" | "error">("idle");

  const journalSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const diarySaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const journalStatusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const diaryStatusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const targetDate = useMemo(() => date ?? toDateString(new Date()), [date]);

  const saveLocalJournal = useCallback(
    (updatedForm: JournalForm, notify = true) => {
      localStorage.setItem(`journal_${targetDate}`, JSON.stringify(updatedForm));
      localStorage.removeItem(`diary_${targetDate}`);
      if (notify) {
        window.dispatchEvent(new CustomEvent(LOCAL_DAILY_BACKUP_CHANGED_EVENT));
      }
    },
    [targetDate],
  );

  const saveLocalDiary = useCallback(
    (content: string) => {
      localStorage.setItem(`diary_note_${targetDate}`, content);
    },
    [targetDate],
  );

  const readLocalJournal = useCallback(() => {
    const saved = localStorage.getItem(`journal_${targetDate}`);
    if (saved) return parseStoredJournal(saved);

    const mistakenDiarySaved = localStorage.getItem(`diary_${targetDate}`);
    if (!mistakenDiarySaved) return null;

    const migratedForm = parseStoredJournal(mistakenDiarySaved);
    if (migratedForm) {
      saveLocalJournal(migratedForm, false);
    }
    return migratedForm;
  }, [saveLocalJournal, targetDate]);

  const readLocalDiary = useCallback(() => {
    return localStorage.getItem(`diary_note_${targetDate}`) ?? null;
  }, [targetDate]);

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      const data = await fetchJournalByDate(targetDate);
      const localForm = readLocalJournal();
      if (localForm !== null) {
        setJournalForm(localForm);
      } else if (data) {
        const remoteForm: JournalForm = {
          accomplishments: data.accomplishments ?? "",
          to_improve: data.to_improve ?? "",
          went_well: data.went_well ?? "",
        };
        setJournalForm(remoteForm);
        if (remoteForm.accomplishments || remoteForm.to_improve || remoteForm.went_well) {
          saveLocalJournal(remoteForm, false);
        }
      } else {
        setJournalForm(EMPTY_JOURNAL_FORM);
      }
      setUseJournalLocal(false);
    } catch {
      setUseJournalLocal(true);
      setJournalForm(readLocalJournal() ?? EMPTY_JOURNAL_FORM);
    }

    try {
      const data = await fetchDiaryByDate(targetDate);
      const localContent = readLocalDiary();
      if (localContent !== null) {
        setDiaryContent(localContent);
      } else {
        const remoteContent = data?.content ?? "";
        setDiaryContent(remoteContent);
        if (remoteContent) {
          saveLocalDiary(remoteContent);
        }
      }
      setUseDiaryLocal(false);
    } catch {
      setUseDiaryLocal(true);
      setDiaryContent(readLocalDiary() ?? "");
    } finally {
      setLoading(false);
    }
  }, [readLocalDiary, readLocalJournal, saveLocalDiary, saveLocalJournal, targetDate]);

  useEffect(() => {
    if (journalSaveTimer.current) clearTimeout(journalSaveTimer.current);
    if (diarySaveTimer.current) clearTimeout(diarySaveTimer.current);
    setJournalSaveStatus("idle");
    setDiarySaveStatus("idle");
    loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (journalSaveTimer.current) clearTimeout(journalSaveTimer.current);
      if (diarySaveTimer.current) clearTimeout(diarySaveTimer.current);
      if (journalStatusTimer.current) clearTimeout(journalStatusTimer.current);
      if (diaryStatusTimer.current) clearTimeout(diaryStatusTimer.current);
    };
  }, []);

  useEffect(() => {
    if (journalSaveStatus !== "idle") {
      if (journalStatusTimer.current) clearTimeout(journalStatusTimer.current);
      journalStatusTimer.current = setTimeout(() => setJournalSaveStatus("idle"), 2000);
    }
  }, [journalSaveStatus]);

  useEffect(() => {
    if (diarySaveStatus !== "idle") {
      if (diaryStatusTimer.current) clearTimeout(diaryStatusTimer.current);
      diaryStatusTimer.current = setTimeout(() => setDiarySaveStatus("idle"), 2000);
    }
  }, [diarySaveStatus]);

  const saveJournal = useCallback(
    async (updatedForm: JournalForm) => {
      if (journalSaveTimer.current) clearTimeout(journalSaveTimer.current);
      setJournalSaving(true);
      saveLocalJournal(updatedForm, false);

      if (useJournalLocal) {
        saveLocalJournal(updatedForm);
        setJournalSaving(false);
        setJournalSaveStatus("saved");
        return;
      }

      try {
        await saveJournalRequest({ date: targetDate, ...updatedForm });
        saveLocalJournal(updatedForm);
        setJournalSaveStatus("saved");
      } catch (err) {
        console.error("저널 저장 실패:", err);
        setUseJournalLocal(true);
        saveLocalJournal(updatedForm);
        setJournalSaveStatus("error");
      } finally {
        setJournalSaving(false);
      }
    },
    [saveLocalJournal, targetDate, useJournalLocal],
  );

  const saveDiary = useCallback(
    async (content: string) => {
      if (diarySaveTimer.current) clearTimeout(diarySaveTimer.current);
      setDiarySaving(true);
      saveLocalDiary(content);

      if (useDiaryLocal) {
        setDiarySaving(false);
        setDiarySaveStatus("saved");
        return;
      }

      try {
        await saveDiaryRequest({ date: targetDate, content });
        saveLocalDiary(content);
        setDiarySaveStatus("saved");
      } catch (err) {
        console.error("일기 저장 실패:", err);
        setUseDiaryLocal(true);
        saveLocalDiary(content);
        setDiarySaveStatus("error");
      } finally {
        setDiarySaving(false);
      }
    },
    [saveLocalDiary, targetDate, useDiaryLocal],
  );

  const updateJournalField = useCallback(
    (key: keyof JournalForm, value: string) => {
      const updated = { ...journalForm, [key]: value };
      setJournalForm(updated);
      saveLocalJournal(updated, false);

      if (journalSaveTimer.current) clearTimeout(journalSaveTimer.current);
      journalSaveTimer.current = setTimeout(() => saveJournal(updated), 1000);
    },
    [journalForm, saveJournal, saveLocalJournal],
  );

  const updateDiaryContent = useCallback(
    (value: string) => {
      setDiaryContent(value);
      saveLocalDiary(value);

      if (diarySaveTimer.current) clearTimeout(diarySaveTimer.current);
      diarySaveTimer.current = setTimeout(() => saveDiary(value), 1000);
    },
    [saveDiary, saveLocalDiary],
  );

  return {
    targetDate,
    journalForm,
    diaryContent,
    loading,
    journalSaving,
    diarySaving,
    journalSaveStatus,
    diarySaveStatus,
    saveJournal,
    saveDiary,
    updateJournalField,
    updateDiaryContent,
  };
}
