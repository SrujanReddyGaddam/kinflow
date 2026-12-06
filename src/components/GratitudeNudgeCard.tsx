"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Heart, Check, X } from "lucide-react";
import { GratitudeNudge } from "@/lib/types";

interface GratitudeNudgeCardProps {
  nudge: GratitudeNudge;
  onSendPreset: (toMemberId: string, message: string) => Promise<void>;
  onDismiss: () => void;
}

export function GratitudeNudgeCard({
  nudge,
  onSendPreset,
  onDismiss,
}: GratitudeNudgeCardProps) {
  const [sendingIndex, setSendingIndex] = useState<number | null>(null);
  const [sent, setSent] = useState(false);

  const handleSend = async (msg: string, idx: number) => {
    setSendingIndex(idx);
    try {
      await onSendPreset(nudge.targetMemberId, msg);
      setSent(true);
    } finally {
      setSendingIndex(null);
    }
  };

  if (sent) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex items-center justify-between rounded-3xl border border-[#CBE0D2] bg-[#EBF3EE] px-5 py-3.5 text-sm text-[#2F5D44]"
      >
        <div className="flex items-center gap-2 font-medium">
          <Check className="h-4 w-4" />
          Warm thank-you sent to {nudge.targetMemberName} 💛
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium text-[#557761] hover:underline cursor-pointer"
        >
          Dismiss
        </button>
      </motion.div>
    );
  }

  return (
    <motion.aside
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative rounded-3xl border border-[#EAD4C6] bg-gradient-to-r from-[#FDF7F2] to-[#FAF1EA] p-4 sm:p-5 shadow-[0_4px_18px_rgba(196,116,87,0.06)]"
    >
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss nudge"
        className="absolute right-3.5 top-3.5 rounded-full p-1 text-[#9A7E6E] transition hover:bg-[#F3E3D8] cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start gap-3 pr-6">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#F4DDD0] text-[#B85E3D]">
          <Heart className="h-4 w-4 fill-current" />
        </div>
        <div className="space-y-2.5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A85F42]">
              Private Micro-Gratitude Nudge
            </p>
            <p className="mt-0.5 text-sm font-medium text-[#292524]">
              {nudge.prompt}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {nudge.presets.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                disabled={sendingIndex !== null}
                onClick={() => handleSend(preset, idx)}
                className="rounded-2xl border border-[#E6CBB9] bg-white/90 px-3 py-1.5 text-left text-xs font-medium text-[#5C4438] transition hover:border-[#C47457] hover:bg-white active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                {sendingIndex === idx ? "Sending…" : preset}
              </button>
            ))}
          </div>
        </div>
      </div>
    </motion.aside>
  );
}
