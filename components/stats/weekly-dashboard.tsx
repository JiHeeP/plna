"use client";

import Link from "next/link";
import { CheckCircle2, ChevronLeft, ChevronRight, Circle, Save } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { isQuotaLoadError, useWeeklyDashboard } from "@/hooks/use-weekly-dashboard";
import type { DashboardDailyData } from "@/lib/client/daily-api";
import { PILLAR_COLORS, PILLAR_LABELS, PILLAR_TEXT_COLORS } from "@/lib/constants";
import { summarizeWeeklyPillars } from "@/lib/todo-pillar";
import type { WeeklyGoal } from "@/lib/types";
import { formatWeekLabel, shiftWeek } from "@/lib/utils";

const DAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];

function habitRateColor(rate: number) {
  if (rate >= 70) return "text-green-600";
  if (rate >= 40) return "text-amber-600";
  return "text-red-500";
}

function PillarBalanceCard({
  dailyData,
  weeklyGoals,
}: {
  dailyData: DashboardDailyData[];
  weeklyGoals: WeeklyGoal[];
}) {
  const { pillars, untagged } = summarizeWeeklyPillars(
    dailyData.flatMap((day) => day.todos),
    weeklyGoals,
  );
  const maxCompleted = Math.max(1, ...pillars.map((row) => row.todoCompleted));
  const hasAnyTagged = pillars.some((row) => row.todoTotal > 0);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm lg:text-base">이번 주 필러 균형</CardTitle>
      </CardHeader>
      <CardContent className="pt-0 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {pillars.map((row) => (
            <div key={row.pillar} className="rounded-lg border p-2 lg:p-3 space-y-1.5">
              <div className={`text-xs lg:text-sm font-semibold ${PILLAR_TEXT_COLORS[row.pillar]}`}>
                {PILLAR_LABELS[row.pillar]}
              </div>
              <div className="text-lg lg:text-2xl font-bold leading-none">
                {row.todoCompleted}
                <span className="text-xs lg:text-sm font-normal text-muted-foreground">
                  {" "}
                  / {row.todoTotal} 완료
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                  className={`h-full rounded-full ${PILLAR_COLORS[row.pillar]}`}
                  style={{ width: `${Math.round((row.todoCompleted / maxCompleted) * 100)}%` }}
                />
              </div>
              <div className="text-[10px] lg:text-xs text-muted-foreground">
                {row.goalTotal > 0
                  ? `주간 목표 ${row.goalCompleted}/${row.goalTotal} 달성`
                  : "주간 목표 없음"}
              </div>
            </div>
          ))}
        </div>
        <p className="text-[11px] lg:text-xs text-muted-foreground">
          {hasAnyTagged
            ? `필러를 고르지 않은 할 일: ${untagged.todoCompleted}/${untagged.todoTotal} 완료`
            : "할 일 옆 '필러' 칩을 눌러 일·나다운 나·자산을 고르면 여기에 모입니다."}
        </p>
      </CardContent>
    </Card>
  );
}

export function WeeklyDashboard() {
  const {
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
  } = useWeeklyDashboard();

  if (loading) {
    return (
      <Card>
        <CardContent className="py-6">
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 bg-muted animate-pulse rounded" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data || data.dailyData.length === 0) {
    return (
      <Card>
        <CardContent className="space-y-3 py-6 text-center">
          <p className="text-sm text-muted-foreground">데이터를 불러올 수 없습니다</p>
          {loadError && (
            <div className="space-y-1 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-left">
              <p className="text-xs font-medium text-destructive">
                {loadError.source ? `${loadError.source} 연결 오류` : "연결 오류"}
                {loadError.status ? ` (${loadError.status})` : ""}
              </p>
              <p className="break-words text-xs leading-relaxed text-muted-foreground">
                {loadError.message}
              </p>
            </div>
          )}
          <div className="flex justify-center gap-2">
            <Button size="sm" variant="outline" onClick={retryRemote}>
              다시 시도
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href="/local-daily-backup/status">백업 상태</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const { dailyData, weeklyGoals } = data;
  const hasQuotaError = isQuotaLoadError(loadError);

  const rows = [
    { label: "습관 달성률", key: "habitRate" as const },
    { label: "할 일", key: "todos" as const },
    { label: "잘한 일", key: "went_well" as const },
    { label: "보완할 점", key: "to_improve" as const },
    { label: "오늘 한 일", key: "accomplishments" as const },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg lg:text-xl font-bold">주간 대시보드</h2>
        <div className="flex items-center gap-1">
          {loadError && (
            <span className="text-xs lg:text-sm text-amber-600 mr-1">
              {loadError.source === "partial" ? "일부 데이터 누락 가능" : "로컬 백업 표시 중"}
            </span>
          )}
          {saving && (
            <span className="text-xs lg:text-sm text-muted-foreground mr-1">저장 중...</span>
          )}
          {!saving && saveStatus === "saved" && (
            <span className="text-xs lg:text-sm text-green-600 mr-1">저장됨</span>
          )}
          {!saving && saveStatus === "error" && (
            <span className="text-xs lg:text-sm text-red-500 mr-1">저장 실패</span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          disabled={!week}
          onClick={() => week && setWeek(shiftWeek(week, -1))}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm lg:text-base font-semibold">
          {week ? formatWeekLabel(week) : "-"}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          disabled={!week}
          onClick={() => week && setWeek(shiftWeek(week, 1))}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {loadError && (
        <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <div className="font-medium">
            {hasQuotaError
              ? "Firestore 읽기 한도 초과"
              : "일부 원격 데이터를 불러오지 못했습니다"}
          </div>
          <p className="break-words text-xs leading-relaxed text-amber-900">
            {hasQuotaError
              ? "Firebase read quota가 회복되기 전까지 원격 기록이 비어 보일 수 있습니다. 새 daily 기록은 로컬 백업과 서버 write 경로로 계속 보호됩니다."
              : loadError.message}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={retryRemote}>
              다시 시도
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href="/local-daily-backup/status">백업 상태</Link>
            </Button>
          </div>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="min-w-[640px] w-full text-xs lg:min-w-0 lg:text-base">
              <thead>
                <tr className="border-b">
                  <th className="sticky left-0 bg-background z-10 p-2 text-left font-medium w-20 min-w-20">
                    &nbsp;
                  </th>
                  {DAY_LABELS.map((day, i) => {
                    const d = dailyData[i];
                    const dateNum = d ? new Date(d.date + "T00:00:00").getDate() : "";
                    return (
                      <th
                        key={day}
                        className="p-2 text-center font-medium min-w-[72px] lg:min-w-[92px]"
                      >
                        <div>{day}</div>
                        <div className="text-[10px] lg:text-xs text-muted-foreground font-normal">
                          {dateNum}일
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key} className="border-b last:border-b-0">
                    <td className="sticky left-0 bg-background z-10 p-2 font-medium whitespace-nowrap">
                      {row.label}
                    </td>
                    {dailyData.map((day, i) => (
                      <td key={i} className="p-2 text-center align-top">
                        {row.key === "habitRate" ? (
                          <span className={`font-semibold ${habitRateColor(day.habitRate)}`}>
                            {day.habitRate}%
                          </span>
                        ) : row.key === "todos" ? (
                          day.todoTotal > 0 ? (
                            <div className="space-y-1 text-left">
                              <div className="text-[10px] lg:text-xs font-semibold text-muted-foreground">
                                {day.todoCompleted}/{day.todoTotal} 완료
                              </div>
                              <div className="space-y-0.5">
                                {day.todos.slice(0, 3).map((todo) => (
                                  <div
                                    key={todo.id}
                                    className="flex items-start gap-1.5 text-[11px] lg:text-sm leading-tight text-muted-foreground"
                                  >
                                    {todo.completed ? (
                                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-green-600" />
                                    ) : (
                                      <Circle className="mt-0.5 h-3 w-3 shrink-0 text-gray-400" />
                                    )}
                                    <span className={todo.completed ? "line-through" : ""}>
                                      {todo.text}
                                    </span>
                                  </div>
                                ))}
                                {day.todos.length > 3 && (
                                  <div className="text-[10px] lg:text-xs text-muted-foreground">
                                    +{day.todos.length - 3}
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-[11px] lg:text-sm">-</span>
                          )
                        ) : (
                          <span className="text-muted-foreground text-[11px] lg:text-sm leading-tight block text-left whitespace-pre-line">
                            {day[row.key] || "-"}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <PillarBalanceCard dailyData={dailyData} weeklyGoals={weeklyGoals} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm lg:text-base">이번 주 초점 목표</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-1">
            {weeklyGoals.length === 0 ? (
              <p className="text-xs lg:text-sm text-muted-foreground py-2">
                목표 탭에서 이번 주 목표를 설정해보세요
              </p>
            ) : (
              weeklyGoals.map((goal) => (
                <div key={goal.id} className="flex items-center gap-2 py-1">
                  {goal.completed ? (
                    <CheckCircle2 className="h-4 w-4 text-green-600 flex-shrink-0" />
                  ) : (
                    <Circle className="h-4 w-4 text-gray-400 flex-shrink-0" />
                  )}
                  <span
                    className={`text-xs lg:text-sm flex-1 ${
                      goal.completed ? "line-through text-muted-foreground" : ""
                    }`}
                  >
                    {goal.text}
                  </span>
                  <Badge variant="outline" className="text-[9px] lg:text-xs flex-shrink-0">
                    {PILLAR_LABELS[goal.pillar]}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm lg:text-base">주간 회고</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-3">
            <div className="space-y-1">
              <label className="text-xs lg:text-sm font-medium text-muted-foreground">
                이번주 잘한 점
              </label>
              <Textarea
                value={reflectionForm.went_well}
                onChange={(e) => handleReflectionChange("went_well", e.target.value)}
                placeholder="이번 주 잘한 점을 적어보세요"
                className="min-h-[60px] text-xs lg:text-sm resize-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs lg:text-sm font-medium text-muted-foreground">
                다음주 보완할 점
              </label>
              <Textarea
                value={reflectionForm.to_improve}
                onChange={(e) => handleReflectionChange("to_improve", e.target.value)}
                placeholder="다음 주 보완할 점을 적어보세요"
                className="min-h-[60px] text-xs lg:text-sm resize-none"
              />
            </div>
            <Button
              onClick={() => saveReflection(reflectionForm)}
              disabled={saving}
              className="w-full"
              size="sm"
            >
              <Save className="h-3 w-3 mr-1" />
              {saving ? "저장 중..." : "저장하기"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
