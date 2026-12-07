"use client";

import { motion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  Eye,
  Feather,
  Sparkles,
  HeartHandshake,
  Pencil,
} from "lucide-react";
import { CATEGORY_META, TaskDTO } from "@/lib/types";

interface TaskCardProps {
  task: TaskDTO;
  isBusy?: boolean;
  onComplete: (taskId: string) => void;
  onMercyPass: (taskId: string) => void;
  onEdit: (task: TaskDTO) => void;
}

export function TaskCard({
  task,
  isBusy,
  onComplete,
  onMercyPass,
  onEdit,
}: TaskCardProps) {
  const cat = CATEGORY_META[task.category];

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.2 }}
      className="group relative rounded-3xl border border-[#E8E0D4] bg-white p-4 sm:p-5 shadow-[0_3px_14px_rgba(41,37,36,0.03)] transition hover:border-[#D7CCBC] hover:shadow-[0_6px_22px_rgba(41,37,36,0.06)]"
    >
      <div className="flex flex-col gap-3">
        {/* Top meta pills + subtle Edit button */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cat.badgeClass}`}
            >
              {cat.shortLabel}
            </span>

            <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F0E8] px-2.5 py-0.5 text-[11px] font-medium text-[#6B635B]">
              <Clock className="h-3 w-3" />
              {task.estimatedMinutes}m
            </span>

            {task.urgency === "now" && (
              <span className="inline-flex items-center rounded-full bg-[#F7E8E1] px-2.5 py-0.5 text-[11px] font-semibold text-[#A35235]">
                Priority now
              </span>
            )}

            {task.isInvisibleLabor && (
              <span
                title="Invisible mental-load work is recognized and weighted fairly"
                className="inline-flex items-center gap-1 rounded-full border border-[#DDD2E9] bg-[#F3EEF8] px-2.5 py-0.5 text-[11px] font-medium text-[#60497A]"
              >
                <Eye className="h-3 w-3" />
                Invisible Load
              </span>
            )}

            {task.bonusAppreciation && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E7D4B5] bg-[#FCF4E4] px-2.5 py-0.5 text-[11px] font-medium text-[#8C6626]">
                <HeartHandshake className="h-3 w-3" />
                Bonus Appreciation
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
        <h3 className="text-base font-semibold leading-snug text-[#292524]">
          {task.title}
        </h3>

        {/* Empathetic 1-line AI rationale */}
        {task.aiRationale && (
          <div className="flex items-start gap-2 rounded-2xl bg-[#FAF7F2] px-3 py-2 text-xs leading-relaxed text-[#57534E] border border-[#F0E9DD]">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#557761]" />
            <span>{task.aiRationale}</span>
          </div>
        )}

        {/* Action row: Complete + Zero-Guilt Mercy Button */}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onComplete(task.id)}
            className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-2xl bg-[#557761] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#466451] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            Done
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onMercyPass(task.id)}
            title="Zero-guilt pass: silently lowers today's load and shifts or defers this task"
            className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] px-3.5 py-2.5 text-xs font-medium text-[#6B635B] transition hover:border-[#D4C7B5] hover:bg-[#F3ECE2] hover:text-[#292524] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            <Feather className="h-3.5 w-3.5 text-[#C47457]" />
            Not today / Pass
          </button>
        </div>
      </div>
    </motion.article>
  );
}
