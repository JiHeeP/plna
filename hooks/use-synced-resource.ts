"use client";

import { useEffect } from "react";

import { LOCAL_DAILY_BACKUP_SYNC_EVENT } from "@/lib/local-daily-backup";

const DEFAULT_REFRESH_MS = 5 * 60 * 1000;

/**
 * 위젯 등 다른 창에서 바꾼 기록이 메인 화면에도 따라오도록
 * 주기적 폴링 + 탭 복귀(visibilitychange/focus) + 로컬 백업 동기화 이벤트를 묶어 관리한다.
 * 수정 모드·입력 중(`paused === true`)일 때는 편집 내용이 덮어쓰이지 않도록 일시정지한다.
 */
export function useSyncedResource(
  reload: () => void,
  options: { paused?: boolean; intervalMs?: number } = {},
) {
  const { paused = false, intervalMs = DEFAULT_REFRESH_MS } = options;

  useEffect(() => {
    if (paused) return;

    const timer = setInterval(() => reload(), intervalMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") reload();
    };
    const onSynced = () => reload();

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener(LOCAL_DAILY_BACKUP_SYNC_EVENT, onSynced);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener(LOCAL_DAILY_BACKUP_SYNC_EVENT, onSynced);
    };
  }, [intervalMs, paused, reload]);
}
