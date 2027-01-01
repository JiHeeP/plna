"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SortableList, SortableRow } from "@/components/ui/sortable-list";
import { useHabitChecklist } from "@/hooks/use-habit-checklist";

const CATEGORY_OPTIONS = [
  { value: "health", label: "건강" },
  { value: "career", label: "커리어" },
  { value: "identity", label: "나다운 나" },
  { value: "assets", label: "자산" },
] as const;

export function HabitChecklist({ date }: { date?: string }) {
  const [editMode, setEditMode] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newHabitName, setNewHabitName] = useState("");
  const [newHabitCategory, setNewHabitCategory] = useState<string>("health");

  const {
    habits,
    loading,
    useLocal,
    isCompleted,
    completedCount,
    totalCount,
    pct,
    toggleHabit,
    addHabit,
    removeHabit,
    reorderHabits,
  } = useHabitChecklist({ date, paused: editMode });

  const handleAddHabit = async () => {
    const added = await addHabit(newHabitName, newHabitCategory);
    if (added) {
      setNewHabitName("");
      setShowAddForm(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-6">
          <div className="space-y-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-6 bg-muted animate-pulse rounded" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base lg:text-lg">습관</CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-sm lg:text-base text-muted-foreground">
              {completedCount}/{totalCount} 완료
            </span>
            {!useLocal && (
              <Button
                variant={editMode ? "default" : "ghost"}
                size="icon-xs"
                onClick={() => {
                  setEditMode(!editMode);
                  if (editMode) setShowAddForm(false);
                }}
                title={editMode ? "편집 완료" : "습관 편집"}
              >
                {editMode ? (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 20h9" />
                    <path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z" />
                  </svg>
                )}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0 space-y-1">
        {/* 넓은 화면에선 두 칸 격자로 세로 길이를 줄인다. 순서 바꾸기(수정 모드)는 세로 목록이 편해 한 줄로 둔다. */}
        <div
          className={
            editMode ? "space-y-1" : "space-y-1 lg:grid lg:grid-cols-2 lg:gap-2 lg:space-y-0"
          }
        >
          <SortableList items={habits} enabled={editMode} onReorder={reorderHabits}>
            {habits.map((habit) => (
              <SortableRow
                key={habit.id}
                id={habit.id}
                enabled={editMode}
                className="flex items-center gap-2 bg-background"
              >
                {(handle) => (
                  <>
                    {handle}
                    <label className="flex-1 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-accent cursor-pointer">
                      <Checkbox
                        checked={isCompleted(habit.id)}
                        onCheckedChange={() => toggleHabit(habit)}
                        disabled={editMode}
                      />
                      <span
                        className={`lg:text-base ${
                          isCompleted(habit.id) ? "line-through text-muted-foreground" : ""
                        }`}
                      >
                        {habit.name}
                      </span>
                    </label>
                    {editMode && (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                        onClick={() => removeHabit(habit)}
                        title="삭제"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M18 6 6 18" />
                          <path d="m6 6 12 12" />
                        </svg>
                      </Button>
                    )}
                  </>
                )}
              </SortableRow>
            ))}
          </SortableList>
        </div>

        {editMode && !showAddForm && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full text-muted-foreground"
            onClick={() => setShowAddForm(true)}
          >
            + 새 습관 추가
          </Button>
        )}

        {editMode && showAddForm && (
          <div className="flex flex-col gap-2 pt-2 border-t">
            <Input
              placeholder="습관 이름"
              value={newHabitName}
              onChange={(e) => setNewHabitName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleAddHabit();
                if (e.key === "Escape") {
                  setShowAddForm(false);
                  setNewHabitName("");
                }
              }}
              autoFocus
            />
            <div className="flex gap-1 flex-wrap">
              {CATEGORY_OPTIONS.map((cat) => (
                <Button
                  key={cat.value}
                  variant={newHabitCategory === cat.value ? "default" : "outline"}
                  size="xs"
                  onClick={() => setNewHabitCategory(cat.value)}
                >
                  {cat.label}
                </Button>
              ))}
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                className="flex-1"
                onClick={handleAddHabit}
                disabled={!newHabitName.trim()}
              >
                추가
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowAddForm(false);
                  setNewHabitName("");
                }}
              >
                취소
              </Button>
            </div>
          </div>
        )}

        <div className="pt-3">
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
