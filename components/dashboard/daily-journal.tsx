"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, ChevronDown, NotebookPen, Save, Star, TrendingUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useDailyJournal, type JournalForm } from "@/hooks/use-daily-journal";

const JOURNAL_FIELDS = [
  {
    key: "went_well" as const,
    label: "잘한 일",
    icon: Star,
    placeholder: "오늘 잘한 일은 무엇인가요?",
  },
  {
    key: "to_improve" as const,
    label: "보완하고 싶은 것",
    icon: TrendingUp,
    placeholder: "내일은 어떻게 더 잘할 수 있을까요?",
  },
  {
    key: "accomplishments" as const,
    label: "오늘 한 일",
    icon: BookOpen,
    placeholder: "오늘 무엇을 했나요?",
  },
] as const;

export function DailyJournalCard({ date }: { date?: string }) {
  const {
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
  } = useDailyJournal(date);

  // null이면 자동(내용이 있거나 저녁이면 펼침). 사용자가 누르거나 입력하면 해당 날짜에 대해 그 상태를 따른다.
  const [expandedOverride, setExpandedOverride] = useState<{
    date: string;
    value: boolean;
  } | null>(null);
  const userExpanded = expandedOverride?.date === targetDate ? expandedOverride.value : null;
  const setUserExpanded = (value: boolean) => setExpandedOverride({ date: targetDate, value });

  // 홈 화면 "기록" 위젯 버튼은 /?record=1 로 연다. 그때는 카드를 펼치고 카드까지 내려간다.
  const cardRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRef = useRef(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("record") !== "1") return;
    pendingScrollRef.current = true;
    params.delete("record");
    const rest = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
    const frame = requestAnimationFrame(() => {
      setExpandedOverride({ date: targetDate, value: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [targetDate]);
  useEffect(() => {
    if (!pendingScrollRef.current || loading) return;
    pendingScrollRef.current = false;
    cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loading]);

  const handleJournalChange = (key: keyof JournalForm, value: string) => {
    setUserExpanded(true);
    updateJournalField(key, value);
  };

  const handleDiaryChange = (value: string) => {
    setUserExpanded(true);
    updateDiaryContent(value);
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-6">
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-16 bg-muted animate-pulse rounded" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const filledCount =
    JOURNAL_FIELDS.filter(({ key }) => journalForm[key].trim() !== "").length +
    (diaryContent.trim() !== "" ? 1 : 0);
  const autoExpanded = filledCount > 0 || new Date().getHours() >= 18;
  const expanded = userExpanded ?? autoExpanded;

  return (
    <div ref={cardRef} id="record" className="scroll-mt-4">
      <Card>
        <CardHeader className={expanded ? "pb-2" : undefined}>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setUserExpanded(!expanded)}
              aria-expanded={expanded}
              className="flex flex-1 items-center gap-2 text-left"
            >
              <CardTitle className="text-base lg:text-lg">오늘의 기록</CardTitle>
              <span className="text-xs lg:text-sm text-muted-foreground">
                {filledCount}/{JOURNAL_FIELDS.length + 1} 작성
              </span>
              <ChevronDown
                className={`ml-auto h-4 w-4 text-muted-foreground transition-transform ${
                  expanded ? "rotate-180" : ""
                }`}
              />
            </button>
            {journalSaving && <span className="text-xs text-muted-foreground">저장 중...</span>}
            {!journalSaving && journalSaveStatus === "saved" && (
              <span className="text-xs text-green-600">저장됨</span>
            )}
            {!journalSaving && journalSaveStatus === "error" && (
              <span className="text-xs text-red-500">저장 실패 (로컬에 백업됨)</span>
            )}
          </div>
        </CardHeader>
        {expanded && (
          <CardContent className="pt-0 space-y-4">
            {JOURNAL_FIELDS.map(({ key, label, icon: Icon, placeholder }) => (
              <div key={key} className="space-y-1.5">
                <label className="flex items-center gap-2 text-sm lg:text-base font-medium">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  {label}
                </label>
                <Textarea
                  value={journalForm[key]}
                  onChange={(e) => handleJournalChange(key, e.target.value)}
                  placeholder={placeholder}
                  className="min-h-[72px] text-sm lg:text-base resize-none"
                />
              </div>
            ))}
            <Button
              onClick={() => saveJournal(journalForm)}
              disabled={journalSaving}
              className="w-full"
              size="sm"
            >
              <Save className="h-4 w-4 mr-2" />
              {journalSaving ? "저장 중..." : "기록 저장하기"}
            </Button>

            <div className="border-t pt-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm lg:text-base font-medium">
                  <NotebookPen className="h-4 w-4 text-muted-foreground" />
                  오늘의 일기
                </label>
                {diarySaving && <span className="text-xs text-muted-foreground">저장 중...</span>}
                {!diarySaving && diarySaveStatus === "saved" && (
                  <span className="text-xs text-green-600">저장됨</span>
                )}
                {!diarySaving && diarySaveStatus === "error" && (
                  <span className="text-xs text-red-500">저장 실패 (기기에 보관됨)</span>
                )}
              </div>
              <Textarea
                value={diaryContent}
                onChange={(e) => handleDiaryChange(e.target.value)}
                placeholder="대시보드와 분리해서 남길 오늘의 일기를 적어보세요."
                className="min-h-[120px] text-sm lg:text-base resize-none"
              />
              <Button
                onClick={() => saveDiary(diaryContent)}
                disabled={diarySaving}
                className="w-full"
                size="sm"
                variant="outline"
              >
                <Save className="h-4 w-4 mr-2" />
                {diarySaving ? "저장 중..." : "일기 저장하기"}
              </Button>
            </div>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
