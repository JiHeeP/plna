"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  fetchWeeklyDashboard,
  saveWeeklyReflectionRequest,
  type DashboardDailyData,
  type WeeklyDashboardResponse,
} from "@/lib/client/daily-api";
import {
  buildLocalDailyBackupPayloadFromEntries,
  buildLocalDailyDashboardData,
  LOCAL_DAILY_BACKUP_CHANGED_EVENT,
  LOCAL_DAILY_BACKUP_SYNC_EVENT,
  type LocalDailyDashboardData,
} from "@/lib/local-daily-backup";
import { getISOWeekString } from "@/lib/utils";

const REMOTE_ERROR_STATE_KEY = "plna_weekly_dashboard_remote_error_state";
const REMOTE_RETRY_MS = 10 * 60 * 1000;

export interface DashboardLoadError {
  message: string;
  source?: string;
  status?: number;
}

interface RemoteDashboardErrorState extends DashboardLoadError {
  failed_at?: string;
}

function readLocalDashboardData(week: string | null): LocalDailyDashboardData | null {
  try {
    const payload = buildLocalDailyBackupPayloadFromEntries(
      Array.from({ length: localStorage.length }, (_, index) => {
        const key = localStorage.key(index) ?? "";
        return [key, localStorage.getItem(key) ?? ""] as [string, string];
      }),
    );
    return buildLocalDailyDashboardData(payload, week);
  } catch {
    return null;
  }
}

function readRemoteErrorState(): RemoteDashboardErrorState | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(REMOTE_ERROR_STATE_KEY) ?? "null");
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function saveRemoteErrorState(error: DashboardLoadError) {
  localStorage.setItem(
    REMOTE_ERROR_STATE_KEY,
    JSON.stringify({
      ...error,
      failed_at: new Date().toISOString(),
    }),
  );
}

function clearRemoteErrorState() {
  localStorage.removeItem(REMOTE_ERROR_STATE_KEY);
}

function partialLoadError(data: WeeklyDashboardResponse): DashboardLoadError | null {
  const warnings = data.warnings?.filter((warning) => warning.source && warning.message) ?? [];
  if (warnings.length === 0) return null;

  return {
    source: "partial",
    message: warnings.map((warning) => `${warning.source}: ${warning.message}`).join("; "),
  };
}

export function isQuotaLoadError(error: DashboardLoadError | null) {
  return Boolean(
    error?.message &&
      /RESOURCE_EXHAUSTED|quota exceeded|firestore-quota|firestore quota/i.test(error.message),
  );
}

function isRemoteRetryCoolingDown(state: RemoteDashboardErrorState | null) {
  if (!state?.failed_at) return false;
  const failedAt = Date.parse(state.failed_at);
  return Number.isFinite(failedAt) && Date.now() - failedAt < REMOTE_RETRY_MS;
}

function localToDashboardData(local: LocalDailyDashboardData): WeeklyDashboardResponse {
  return {
    week: local.week,
    dailyData: local.dailyData,
    weeklyGoals: [],
    reflection: null,
  };
}

function hasLocalDayData(day: DashboardDailyData) {
  return (
    day.habitTotal > 0 ||
    day.todoTotal > 0 ||
    Boolean(day.accomplishments || day.went_well || day.to_improve)
  );
}

function mergeDashboardData(
  remote: WeeklyDashboardResponse,
  local: LocalDailyDashboardData | null,
  preferLocalWeek: boolean,
): WeeklyDashboardResponse {
  if (!local) return remote;

  if (local.week !== remote.week) {
    return preferLocalWeek && local.week > remote.week ? localToDashboardData(local) : remote;
  }

  return {
    ...remote,
    dailyData: remote.dailyData.map((remoteDay) => {
      const localDay = local.dailyData.find((day) => day.date === remoteDay.date);
      if (!localDay || !hasLocalDayData(localDay)) return remoteDay;

      return {
        ...remoteDay,
        habitRate: localDay.habitTotal > 0 ? localDay.habitRate : remoteDay.habitRate,
        habitCompleted:
          localDay.habitTotal > 0 ? localDay.habitCompleted : remoteDay.habitCompleted,
        habitTotal: localDay.habitTotal > 0 ? localDay.habitTotal : remoteDay.habitTotal,
        todoCompleted: localDay.todoTotal > 0 ? localDay.todoCompleted : remoteDay.todoCompleted,
        todoTotal: localDay.todoTotal > 0 ? localDay.todoTotal : remoteDay.todoTotal,
        todos: localDay.todoTotal > 0 ? localDay.todos : remoteDay.todos,
        accomplishments: localDay.accomplishments || remoteDay.accomplishments,
        went_well: localDay.went_well || remoteDay.went_well,
        to_improve: localDay.to_improve || remoteDay.to_improve,
      };
    }),
  };
}

export function useWeeklyDashboard() {
  const [week, setWeek] = useState<string | null>(() => getISOWeekString(new Date()));
  const [data, setData] = useState<WeeklyDashboardResponse | null>(null);
  const [loadError, setLoadError] = useState<DashboardLoadError | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [reflectionForm, setReflectionForm] = useState({
    went_well: "",
    to_improve: "",
  });
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved" | "error">("idle");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const localDashboardData = readLocalDashboardData(week);
    const remoteErrorState = readRemoteErrorState();

    if (localDashboardData && isRemoteRetryCoolingDown(remoteErrorState)) {
      const dashboardData = localToDashboardData(localDashboardData);
      setLoadError({
        message: remoteErrorState?.message ?? "원격 대시보드 재시도 대기 중",
        source: remoteErrorState?.source,
        status: remoteErrorState?.status,
      });
      if (dashboardData.week !== week) setWeek(dashboardData.week);
      setData(dashboardData);
      setReflectionForm({ went_well: "", to_improve: "" });
      setLoading(false);
      return;
    }

    try {
      const result = await fetchWeeklyDashboard(week);
      if (!result.ok || !result.data) {
        const error = result.error ?? { message: `HTTP ${result.status}`, status: result.status };
        setLoadError(error);
        saveRemoteErrorState(error);
        if (localDashboardData) {
          const dashboardData = localToDashboardData(localDashboardData);
          if (dashboardData.week !== week) setWeek(dashboardData.week);
          setData(dashboardData);
          setReflectionForm({ went_well: "", to_improve: "" });
        } else {
          setData(null);
        }
        return;
      }

      clearRemoteErrorState();
      const remoteDashboardData = result.data;
      const dashboardData = mergeDashboardData(remoteDashboardData, localDashboardData, !week);
      const partialError = partialLoadError(remoteDashboardData);
      setLoadError(partialError);
      if (partialError) saveRemoteErrorState(partialError);
      if (dashboardData.week !== week) setWeek(dashboardData.week);
      setData(dashboardData);
      setReflectionForm({
        went_well: dashboardData.reflection?.went_well ?? "",
        to_improve: dashboardData.reflection?.to_improve ?? "",
      });
    } catch (error) {
      const dashboardError: DashboardLoadError = {
        message: error instanceof Error ? error.message : "대시보드 데이터를 불러오지 못했습니다",
      };
      setLoadError(dashboardError);
      saveRemoteErrorState(dashboardError);
      if (localDashboardData) {
        const dashboardData = localToDashboardData(localDashboardData);
        if (dashboardData.week !== week) setWeek(dashboardData.week);
        setData(dashboardData);
        setReflectionForm({ went_well: "", to_improve: "" });
      } else {
        setData(null);
      }
    } finally {
      setLoading(false);
    }
  }, [week]);

  useEffect(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveStatus("idle");
    load();
  }, [load, reloadToken]);

  useEffect(() => {
    const handleLocalBackupSynced = () => {
      setWeek(getISOWeekString(new Date()));
      setData(null);
      setReloadToken((value) => value + 1);
    };

    window.addEventListener(LOCAL_DAILY_BACKUP_CHANGED_EVENT, handleLocalBackupSynced);
    window.addEventListener(LOCAL_DAILY_BACKUP_SYNC_EVENT, handleLocalBackupSynced);
    return () => {
      window.removeEventListener(LOCAL_DAILY_BACKUP_CHANGED_EVENT, handleLocalBackupSynced);
      window.removeEventListener(LOCAL_DAILY_BACKUP_SYNC_EVENT, handleLocalBackupSynced);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (statusTimer.current) clearTimeout(statusTimer.current);
    };
  }, []);

  useEffect(() => {
    if (saveStatus !== "idle") {
      if (statusTimer.current) clearTimeout(statusTimer.current);
      statusTimer.current = setTimeout(() => setSaveStatus("idle"), 2000);
    }
  }, [saveStatus]);

  const saveReflection = useCallback(
    async (form: typeof reflectionForm) => {
      if (!week) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      setSaving(true);
      try {
        await saveWeeklyReflectionRequest({ week, ...form });
        setSaveStatus("saved");
      } catch {
        setSaveStatus("error");
      } finally {
        setSaving(false);
      }
    },
    [week],
  );

  const handleReflectionChange = useCallback(
    (key: "went_well" | "to_improve", value: string) => {
      const updated = { ...reflectionForm, [key]: value };
      setReflectionForm(updated);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => saveReflection(updated), 1000);
    },
    [reflectionForm, saveReflection],
  );

  const retryRemote = useCallback(() => {
    clearRemoteErrorState();
    setReloadToken((value) => value + 1);
  }, []);

  return {
    week,
    setWeek,
    data,
    loadError,
    loading,
    reflectionForm,
    saving,
    saveStatus,
    saveReflection,
    handleReflectionChange,
    retryRemote,
  };
}
