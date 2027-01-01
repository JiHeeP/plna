"use client";

import { useState } from "react";
import { Check, Pencil, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SortableList, SortableRow } from "@/components/ui/sortable-list";
import { nextTodoPillar, useDailyTodos } from "@/hooks/use-daily-todos";
import { PILLAR_COLORS } from "@/lib/constants";
import {
  TODO_CATEGORIES,
  TODO_CATEGORY_ICONS,
  TODO_CATEGORY_LABELS,
  emptyByCategory,
  type TodoCategory,
} from "@/lib/todo-category";
import { TODO_PILLAR_SHORT_LABELS } from "@/lib/todo-pillar";
import type { DailyTodo, Pillar } from "@/lib/types";

function PillarChip({
  pillar,
  onClick,
  title,
}: {
  pillar: Pillar | null | undefined;
  onClick?: () => void;
  title?: string;
}) {
  const className = pillar
    ? `${PILLAR_COLORS[pillar]} text-white`
    : "border border-dashed border-muted-foreground/40 text-muted-foreground";
  const label = pillar ? TODO_PILLAR_SHORT_LABELS[pillar] : "필러";
  const base = `shrink-0 rounded-full px-2 py-0.5 text-[10px] lg:text-xs font-medium ${className}`;
  if (!onClick) return <span className={base}>{label}</span>;
  return (
    <button type="button" onClick={onClick} title={title} className={`${base} hover:opacity-80`}>
      {label}
    </button>
  );
}

export function DailyTodoList({
  date,
  onTodosChange,
}: {
  date?: string;
  /** 홈의 '오늘의 초점' 카드처럼 할 일 목록을 함께 보여줄 곳에 현재 목록을 알려준다. */
  onTodosChange?: (todos: DailyTodo[]) => void;
}) {
  const [newTexts, setNewTexts] = useState<Record<TodoCategory, string>>(() =>
    emptyByCategory(() => ""),
  );
  const [newPillars, setNewPillars] = useState<Record<TodoCategory, Pillar | null>>(() =>
    emptyByCategory<Pillar | null>(() => null),
  );
  const [editMode, setEditMode] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const busy =
    editMode ||
    editingId !== null ||
    TODO_CATEGORIES.some((category) => newTexts[category].trim() !== "");

  const {
    todos,
    grouped,
    loading,
    completedCount,
    addTodo,
    toggleTodo,
    cyclePillar,
    updateTodoText,
    deleteTodo,
    reorderCategory,
  } = useDailyTodos({ date, paused: busy, onTodosChange });

  const handleAdd = async (category: TodoCategory) => {
    const added = await addTodo(category, newTexts[category], newPillars[category]);
    if (added) {
      setNewTexts((prev) => ({ ...prev, [category]: "" }));
    }
  };

  const startEdit = (todo: DailyTodo) => {
    setEditingId(todo.id);
    setEditingText(todo.text);
  };

  const saveEdit = async (id: string) => {
    const text = editingText.trim();
    if (!text) return;
    setEditingId(null);
    await updateTodoText(id, text);
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-6">
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-6 bg-muted animate-pulse rounded" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const renderSection = (category: TodoCategory) => {
    const sectionTodos = grouped[category];
    const sectionCompleted = sectionTodos.filter((t) => t.completed).length;

    return (
      <div key={category} className="space-y-1">
        <div className="flex items-center justify-between pt-1">
          <span className="text-sm lg:text-base font-semibold">
            {TODO_CATEGORY_ICONS[category]} {TODO_CATEGORY_LABELS[category]}
          </span>
          {sectionTodos.length > 0 && (
            <span className="text-xs lg:text-sm text-muted-foreground">
              {sectionCompleted}/{sectionTodos.length} 완료
            </span>
          )}
        </div>

        <SortableList
          items={sectionTodos}
          enabled={editMode}
          onReorder={(ordered) => reorderCategory(category, ordered)}
        >
          {sectionTodos.map((todo, idx) => (
            <SortableRow
              key={todo.id}
              id={todo.id}
              enabled={editMode}
              className="flex items-center gap-2 rounded-lg px-2 py-2.5 group transition-colors hover:bg-accent bg-background"
            >
              {(handle) => (
                <>
                  {handle}
                  <span className="text-[11px] lg:text-xs font-semibold text-muted-foreground w-6">
                    #{idx + 1}
                  </span>
                  <Checkbox checked={todo.completed} onCheckedChange={() => toggleTodo(todo.id)} />

                  {editMode ? (
                    editingId === todo.id ? (
                      <Input
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onBlur={() => saveEdit(todo.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveEdit(todo.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        className="h-8 text-sm lg:text-base"
                        autoFocus
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEdit(todo)}
                        className="flex-1 text-left text-sm lg:text-base"
                      >
                        {todo.text}
                      </button>
                    )
                  ) : (
                    <span
                      className={`flex-1 text-left text-sm lg:text-base ${
                        todo.completed ? "line-through text-muted-foreground" : ""
                      }`}
                    >
                      {todo.text}
                    </span>
                  )}

                  {editMode ? (
                    <PillarChip
                      pillar={todo.pillar}
                      onClick={() => cyclePillar(todo)}
                      title="눌러서 필러 바꾸기"
                    />
                  ) : (
                    todo.pillar && <PillarChip pillar={todo.pillar} />
                  )}

                  {editMode && (
                    <button
                      type="button"
                      onClick={() => deleteTodo(todo)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </>
              )}
            </SortableRow>
          ))}
        </SortableList>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAdd(category);
          }}
          className="flex items-center gap-2"
        >
          <Input
            value={newTexts[category]}
            onChange={(e) => setNewTexts((prev) => ({ ...prev, [category]: e.target.value }))}
            placeholder={`${TODO_CATEGORY_LABELS[category]} 할 일 추가...`}
            className="h-9 text-sm lg:text-base"
          />
          <PillarChip
            pillar={newPillars[category]}
            onClick={() =>
              setNewPillars((prev) => ({ ...prev, [category]: nextTodoPillar(prev[category]) }))
            }
            title="눌러서 필러 고르기 (없음 → 일 → 나다운 나 → 자산)"
          />
          <Button type="submit" size="sm" variant="ghost" className="h-9 px-2">
            <Plus className="h-4 w-4" />
          </Button>
        </form>
      </div>
    );
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base lg:text-lg">오늘의 할 일</CardTitle>
          <div className="flex items-center gap-2">
            {todos.length > 0 && (
              <span className="text-sm lg:text-base text-muted-foreground">
                {completedCount}/{todos.length} 완료
              </span>
            )}
            <Button
              variant={editMode ? "default" : "ghost"}
              size="icon-xs"
              onClick={() => {
                setEditMode((v) => !v);
                setEditingId(null);
              }}
              title={editMode ? "수정 완료" : "수정 모드"}
            >
              {editMode ? <Check className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0 space-y-4">
        {TODO_CATEGORIES.map((category) => renderSection(category))}

        {todos.length > 0 && (
          <div className="pt-1">
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-500"
                style={{ width: `${Math.round((completedCount / todos.length) * 100)}%` }}
              />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
