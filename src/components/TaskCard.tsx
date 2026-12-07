"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  Eye,
  Feather,
  Sparkles,
  HeartHandshake,
  Pencil,
  Repeat,
  ArrowRightLeft,
  Calendar,
  Flag,
} from "lucide-react";
import { CATEGORY_META, MemberDTO, PRIORITY_META, TaskDTO } from "@/lib/types";
import { getDaysUntilDueDate, isFinancialOrTimeSensitive } from "@/lib/ai-balancer";

interface TaskCardProps {
  task: TaskDTO;
  assignee?: MemberDTO | null;
  showAssigneeBadge?: boolean;
  partner?: MemberDTO | null;
  isBusy?: boolean;
  onComplete: (taskId: string) => void;
  onMercyPass: (taskId: string) => void;
  onHandToPartner?: (taskId: string, partnerId: string) => void;
  onEdit: (task: TaskDTO) => void;
}

function formatDueBadge(dueDate: string | null): {
  label: string;
  className: string;
} | null {
  const days = getDaysUntilDueDate(dueDate);
  if (days === null || !dueDate) return null;
  if (days < 0) {
    return {
      label: `Overdue (${Math.abs(days)}d)`,
      className: "bg-[#FBE4DC] text-[#9A3A21] border-[#E4B3A0]",
    };
  }
  if (days === 0) {
    return {
      label: "Due today",
      className: "bg-[#FBE4DC] text-[#9A3A21] border-[#E4B3A0]",
    };
  }
  if (days === 1) {
    return {
      label: "Due tomorrow",
      className: "bg-[#FBF0DC] text-[#8A5A1A] border-[#E8D0A3]",
    };
  }
  if (days <= 3) {
    return {
      label: `Due in ${days}d`,
      className: "bg-[#FBF0DC] text-[#8A5A1A] border-[#E8D0A3]",
    };
  }
  const formatted = new Date(`${dueDate}T12:00:00`).toLocaleDateString(
    undefined,
    { month: "short", day: "numeric" }
  );
  return {
    label: `Due ${formatted}`,
    className: "bg-[#EEF1F7] text-[#41517A] border-[#D0D7EA]",
  };
}

export function TaskCard({
  task,
  assignee,
  showAssigneeBadge = false,
  partner,
  isBusy,
  onComplete,
  onMercyPass,
  onHandToPartner,
  onEdit,
}: TaskCardProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const cat = CATEGORY_META[task.category];
  const priorityMeta = PRIORITY_META[task.priority] ?? PRIORITY_META.normal;
  const dueBadge = mounted
    ? formatDueBadge(task.dueDate)
    : task.dueDate
      ? {
          label: `Due ${task.dueDate}`,
          className: "bg-[#EEF1F7] text-[#41517A] border-[#D0D7EA]",
        }
      : null;
  const isDueUrgent =
    mounted &&
    task.dueDate !== null &&
    (getDaysUntilDueDate(task.dueDate) ?? 99) <= 1;
  const financialHint = isFinancialOrTimeSensitive(task.title);

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.18 }}
      className={`group relative rounded-3xl border bg-white p-4 shadow-[0_3px_14px_rgba(41,37,36,0.03)] transition hover:shadow-[0_6px_20px_rgba(41,37,36,0.06)] ${
        task.priority === "critical" || isDueUrgent
          ? "border-[#E8C9BA] hover:border-[#D9AE99]"
          : "border-[#E8E0D4] hover:border-[#D7CCBC]"
      }`}
    >
      <div className="flex flex-col gap-2.5">
        {/* Top meta pills + subtle Edit button */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {showAssigneeBadge && assignee && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#292524] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: assignee.avatarColor }}
                />
                {assignee.name}
              </span>
            )}

            {(task.priority === "critical" || task.priority === "high") && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${priorityMeta.badgeClass}`}
              >
                <Flag className="h-2.5 w-2.5" />
                {task.priority === "critical" && financialHint
                  ? "Critical · Financial"
                  : priorityMeta.shortLabel}
              </span>
            )}

            {dueBadge && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${dueBadge.className}`}
              >
                <Calendar className="h-2.5 w-2.5" />
                {dueBadge.label}
              </span>
            )}

            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cat.badgeClass}`}
            >
              {cat.shortLabel}
            </span>

            <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F0E8] px-2 py-0.5 text-[11px] font-medium text-[#6B635B]">
              <Clock className="h-3 w-3" />
              {task.estimatedMinutes}m
            </span>

            {task.recurrence !== "none" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF3EF] px-2 py-0.5 text-[11px] font-medium text-[#42664F] capitalize">
                <Repeat className="h-2.5 w-2.5" />
                {task.recurrence}
              </span>
            )}

            {task.isInvisibleLabor && (
              <span
                title="Invisible mental-load work is recognized and weighted fairly"
                className="inline-flex items-center gap-1 rounded-full border border-[#DDD2E9] bg-[#F3EEF8] px-2 py-0.5 text-[11px] font-medium text-[#60497A]"
              >
                <Eye className="h-3 w-3" />
                Mental Load
              </span>
            )}

            {task.bonusAppreciation && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E7D4B5] bg-[#FCF4E4] px-2 py-0.5 text-[11px] font-medium text-[#8C6626]">
                <HeartHandshake className="h-3 w-3" />
                Bonus
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onEdit(task)}
            title="Edit or delete task"
            aria-label={`Edit ${task.title}`}
            className="shrink-0 rounded-xl p-1.5 text-[#8C837A] transition hover:bg-[#F5F0E8] hover:text-[#292524] cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Title */}
        <h3 className="text-[15px] font-semibold leading-snug text-[#292524]">
          {task.title}
        </h3>

        {/* Subtle 1-line rationale */}
        {task.aiRationale && (
          <div className="flex items-start gap-1.5 rounded-2xl bg-[#FAF7F2] px-3 py-1.5 text-[11px] leading-relaxed text-[#57534E] border border-[#F0E9DD]">
            <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-[#557761]" />
            <span>{task.aiRationale}</span>
          </div>
        )}

        {/* Action row: Done + Direct Hand to Partner + Zero-Guilt Pass */}
        <div className="mt-0.5 flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onComplete(task.id)}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#557761] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#466451] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Done
          </button>

          {partner && onHandToPartner && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onHandToPartner(task.id, partner.id)}
              title={`Ask ${partner.name} to take this`}
              className="inline-flex items-center justify-center gap-1 rounded-2xl border border-[#E5DDD0] bg-white px-3 py-2 text-xs font-medium text-[#57534E] transition hover:border-[#CFC5B6] hover:bg-[#F5F0E8] hover:text-[#292524] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <ArrowRightLeft className="h-3 w-3 text-[#58678C]" />
              Ask {partner.name}
            </button>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onMercyPass(task.id)}
            title="Zero-guilt pass: soften today's load and pause or hand off gently"
            className="ml-auto inline-flex items-center justify-center gap-1 rounded-2xl border border-[#EFE7DB] bg-[#FAF7F2] px-3 py-2 text-xs font-medium text-[#78716C] transition hover:border-[#D4C7B5] hover:bg-[#F3ECE2] hover:text-[#292524] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            <Feather className="h-3 w-3 text-[#C47457]" />
            Pass
          </button>
        </div>
      </div>
    </motion.article>
  );
}
