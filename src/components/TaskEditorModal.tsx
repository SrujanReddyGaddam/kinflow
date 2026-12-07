"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  X,
  Trash2,
  Sparkles,
  Eye,
  Clock,
  Check,
  Repeat,
  Calendar,
  Flag,
} from "lucide-react";
import {
  CATEGORY_META,
  getTodayDateString,
  MemberDTO,
  PRIORITY_META,
  TASK_BUCKETS,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  TASK_RECURRENCES,
  TASK_URGENCIES,
  TaskBucket,
  TaskCategory,
  TaskDTO,
  TaskPriority,
  TaskRecurrence,
  TaskUrgency,
  TIME_OF_DAY_META,
  TIME_OF_DAY_SLOTS,
  TimeOfDaySlot,
} from "@/lib/types";

export interface TaskEditorSavePayload {
  title: string;
  category: TaskCategory;
  estimatedMinutes: number;
  urgency: TaskUrgency;
  priority: TaskPriority;
  dueDate: string | null;
  timeOfDay: TimeOfDaySlot;
  recurrence: TaskRecurrence;
  bucket: TaskBucket;
  isInvisibleLabor: boolean;
  assignedToMemberId: string | null; // null = auto-balance
}

interface TaskEditorModalProps {
  mode: "create" | "edit";
  task?: TaskDTO | null;
  defaultBucket?: TaskBucket;
  members: MemberDTO[];
  activeMemberId: string;
  onSave: (payload: TaskEditorSavePayload) => Promise<void>;
  onDelete?: (taskId: string) => Promise<void>;
  onClose: () => void;
}

const MINUTE_OPTIONS = [5, 10, 15, 20, 30, 45, 60];

const RECURRENCE_LABELS: Record<TaskRecurrence, string> = {
  none: "One-Time",
  daily: "Daily Duty",
  weekly: "Weekly",
  monthly: "Monthly",
};

function offsetDateStr(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return getTodayDateString(d);
}

export function TaskEditorModal({
  mode,
  task,
  defaultBucket = "routine",
  members,
  activeMemberId,
  onSave,
  onDelete,
  onClose,
}: TaskEditorModalProps) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [category, setCategory] = useState<TaskCategory>(
    task?.category ??
      (defaultBucket === "supplies_research" ? "errands" : "admin_mental_load")
  );
  const [estimatedMinutes, setEstimatedMinutes] = useState<number>(
    task?.estimatedMinutes ?? 15
  );
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? "normal"
  );
  const [urgency, setUrgency] = useState<TaskUrgency>(task?.urgency ?? "today");
  const [dueDate, setDueDate] = useState<string>(task?.dueDate ?? "");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDaySlot>(
    task?.timeOfDay ?? "anytime"
  );
  const [recurrence, setRecurrence] = useState<TaskRecurrence>(
    task?.recurrence ?? "none"
  );
  const [bucket, setBucket] = useState<TaskBucket>(
    task?.bucket ?? defaultBucket
  );
  const [isInvisibleLabor, setIsInvisibleLabor] = useState<boolean>(
    task?.isInvisibleLabor ?? defaultBucket === "supplies_research"
  );
  const [assignedToMemberId, setAssignedToMemberId] = useState<string | null>(
    mode === "edit"
      ? (task?.assignedToMemberId ?? null)
      : defaultBucket === "supplies_research"
        ? null
        : null // Default to Auto-balance so KinFlow assigns between Srujan & Sumarika, or pick directly!
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const appMembers = members.filter((m) => m.usesApp !== false);

  const isDailyDuty = recurrence === "daily";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        category,
        estimatedMinutes,
        urgency: priority === "critical" ? "now" : urgency,
        priority,
        dueDate: dueDate.trim() ? dueDate.trim() : null,
        timeOfDay,
        recurrence,
        bucket,
        isInvisibleLabor,
        assignedToMemberId,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!task || !onDelete || deleting) return;
    setDeleting(true);
    try {
      await onDelete(task.id);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const todayStr = offsetDateStr(0);
  const tomorrowStr = offsetDateStr(1);
  const in3DaysStr = offsetDateStr(3);
  const nextWeekStr = offsetDateStr(7);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/40 p-4 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl border border-[#E8E0D4] bg-[#FAF7F2] p-6 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close task editor"
          className="absolute right-4 top-4 rounded-full p-2 text-[#78716C] hover:bg-[#EDE6DA] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 className="text-lg font-semibold text-[#292524]">
          {mode === "create" ? "Add Task or Daily Duty" : "Edit Task"}
        </h2>
        <p className="mt-0.5 text-xs text-[#78716C]">
          Daily duties repeat in their time window; one-time tasks rank by priority, financial/return urgency, and deadline.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Title */}
          <div>
            <label
              htmlFor="task-title-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#57534E]"
            >
              Task
            </label>
            <input
              id="task-title-input"
              type="text"
              autoFocus
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Return Amazon package, Pay water bill, Morning crawl floor clean"
              className="w-full rounded-2xl border border-[#E5DDD0] bg-white px-4 py-2.5 text-sm text-[#292524] placeholder:text-[#9A9188] focus:border-[#557761] focus:outline-none"
            />
          </div>

          {/* Step 1: Daily Duty vs One-Time (plus Weekly/Monthly) */}
          <div>
            <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#57534E]">
              <Repeat className="h-3.5 w-3.5 text-[#557761]" />
              Duty Type / Cadence
            </p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {TASK_RECURRENCES.map((r) => {
                const selected = recurrence === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setRecurrence(r);
                      if (r === "daily" && timeOfDay === "anytime") {
                        setTimeOfDay("morning");
                      }
                    }}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? "border-[#557761] bg-[#E6EFE9] text-[#2F5D44]"
                        : "border-[#E5DDD0] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                    }`}
                  >
                    {RECURRENCE_LABELS[r]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Priority Selector */}
          <div>
            <p className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#57534E]">
              <Flag className="h-3.5 w-3.5 text-[#C47457]" />
              Priority
            </p>
            <p className="mb-2 text-[11px] text-[#8C837A]">
              Returns, bills &amp; financial items automatically rank above routine chores like bathroom cleaning.
            </p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {TASK_PRIORITIES.map((p) => {
                const meta = PRIORITY_META[p];
                const selected = priority === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? `${meta.badgeClass} ring-2 ring-[#557761]/20`
                        : "border-[#E5DDD0] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Timeline / Deadline (especially helpful for One-Time tasks!) */}
          {!isDailyDuty && (
            <div>
              <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#57534E]">
                <Calendar className="h-3.5 w-3.5 text-[#58678C]" />
                Deadline / Timeline
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: "No deadline", value: "" },
                  { label: "Today", value: todayStr },
                  { label: "Tomorrow", value: tomorrowStr },
                  { label: "In 3 days", value: in3DaysStr },
                  { label: "Next week", value: nextWeekStr },
                ].map((opt) => {
                  const selected = dueDate === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setDueDate(opt.value)}
                      className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        selected
                          ? "border-[#58678C] bg-[#ECEFF6] text-[#3A4A70]"
                          : "border-[#E5DDD0] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  aria-label="Custom deadline date"
                  className="rounded-xl border border-[#E5DDD0] bg-white px-2.5 py-1.5 text-xs text-[#292524] focus:border-[#557761] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Time of Day (shown for Daily Duties or Routine tasks) */}
          {bucket === "routine" && (
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#57534E]">
                Time of Day Window
              </p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {TIME_OF_DAY_SLOTS.map((slot) => {
                  const meta = TIME_OF_DAY_META[slot];
                  const selected = timeOfDay === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setTimeOfDay(slot)}
                      className={`rounded-xl border px-2.5 py-2 text-center text-xs font-medium transition cursor-pointer ${
                        selected
                          ? "border-[#58678C] bg-[#ECEFF6] text-[#3A4A70]"
                          : "border-[#E5DDD0] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                      }`}
                    >
                      {meta.emoji}{" "}
                      {slot === "evening"
                        ? "Evening"
                        : slot === "midday"
                          ? "Midday"
                          : slot === "morning"
                            ? "Morning"
                            : "Anytime"}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Category + List Bucket */}
          <div className="grid gap-4 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#57534E]">
                Category
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TASK_CATEGORIES.map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const selected = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        selected
                          ? `${meta.badgeClass} ring-2 ring-[#557761]/25`
                          : "border-[#E5DDD0] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                      }`}
                    >
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-5">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#57534E]">
                List
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {TASK_BUCKETS.map((b) => {
                  const selected = bucket === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setBucket(b)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        selected
                          ? "border-[#557761] bg-[#E6EFE9] text-[#2F5D44]"
                          : "border-[#E5DDD0] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                      }`}
                    >
                      {b === "routine" ? "Today (Duties & Tasks)" : "Supplies & Research"}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Estimated Time + Urgency */}
          <div className="grid gap-4 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#57534E]">
                <Clock className="h-3.5 w-3.5 text-[#58678C]" />
                Time It Takes
              </p>
              <div className="flex flex-wrap gap-1.5">
                {MINUTE_OPTIONS.map((m) => {
                  const selected = estimatedMinutes === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setEstimatedMinutes(m)}
                      className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        selected
                          ? "border-[#58678C] bg-[#ECEFF6] text-[#3A4A70]"
                          : "border-[#E5DDD0] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                      }`}
                    >
                      {m}m
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-5">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#57534E]">
                Urgency
              </p>
              <div className="grid grid-cols-3 gap-1">
                {TASK_URGENCIES.map((u) => {
                  const selected = urgency === u;
                  return (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setUrgency(u)}
                      className={`rounded-xl border px-2 py-1.5 text-center text-[11px] font-semibold capitalize transition cursor-pointer ${
                        selected
                          ? "border-[#557761] bg-[#E6EFE9] text-[#2F5D44]"
                          : "border-[#E5DDD0] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                      }`}
                    >
                      {u}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Assign To */}
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#57534E]">
              Assign To
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setAssignedToMemberId(null)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  assignedToMemberId === null
                    ? "border-[#557761] bg-[#E6EFE9] text-[#2F5D44]"
                    : "border-[#E5DDD0] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Auto-assign between us
              </button>

              {appMembers.map((m) => {
                const selected = assignedToMemberId === m.id;
                const isMe = m.id === activeMemberId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAssignedToMemberId(m.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? "border-[#292524] bg-[#292524] text-white"
                        : "border-[#E5DDD0] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: m.avatarColor }}
                    />
                    {m.name}
                    {isMe ? " (Me)" : ""}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Invisible Mental Load Toggle */}
          <button
            type="button"
            onClick={() => setIsInvisibleLabor((v) => !v)}
            className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition cursor-pointer ${
              isInvisibleLabor
                ? "border-[#D1C1E3] bg-[#F3EEF8]"
                : "border-[#E8E0D4] bg-white hover:border-[#D6CCBE]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Eye
                className={`h-4 w-4 ${
                  isInvisibleLabor ? "text-[#60497A]" : "text-[#8C837A]"
                }`}
              />
              <div>
                <p className="text-xs font-semibold text-[#292524]">
                  Invisible Mental Load / Financial Admin
                </p>
                <p className="text-[11px] text-[#78716C]">
                  Bills, returns, baby research, supply tracking (+15% hidden equity)
                </p>
              </div>
            </div>
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-md border transition ${
                isInvisibleLabor
                  ? "border-[#60497A] bg-[#60497A] text-white"
                  : "border-[#CFC5B6] bg-[#FAF7F2]"
              }`}
            >
              {isInvisibleLabor && <Check className="h-3.5 w-3.5" />}
            </span>
          </button>

          {/* Footer actions */}
          <div className="flex items-center justify-between gap-2 pt-2">
            {mode === "edit" && task && onDelete ? (
              <button
                type="button"
                disabled={deleting || saving}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E8D2C6] bg-[#FAF0EA] px-3.5 py-2 text-xs font-semibold text-[#9A4E34] transition hover:bg-[#F4E2D8] disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleting ? "Removing…" : "Delete"}
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-2xl border border-[#E5DDD0] bg-white px-4 py-2 text-xs font-semibold text-[#57534E] hover:bg-[#F3ECE2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !title.trim()}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-[#557761] px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#466451] disabled:opacity-50 cursor-pointer"
              >
                {saving
                  ? "Saving…"
                  : mode === "create"
                    ? "Add Task"
                    : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
