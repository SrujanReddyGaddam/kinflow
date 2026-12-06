"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { X, Sparkles } from "lucide-react";
import {
  CATEGORY_META,
  MemberDTO,
  SkillPreferences,
  TASK_CATEGORIES,
  TaskCategory,
} from "@/lib/types";

interface PreferencesModalProps {
  member: MemberDTO;
  onSave: (memberId: string, prefs: SkillPreferences) => Promise<void>;
  onClose: () => void;
}

const LEVELS = [
  { label: "Drain Me", value: 1, activeClass: "bg-[#F6E8E1] text-[#9A4E34] border-[#DFC0B2]" },
  { label: "Don't Mind", value: 3, activeClass: "bg-[#F2EFE9] text-[#4A4641] border-[#D3CBBF]" },
  { label: "Enjoy", value: 5, activeClass: "bg-[#E6EFE9] text-[#2F5D44] border-[#BDD6C5]" },
];

export function PreferencesModal({
  member,
  onSave,
  onClose,
}: PreferencesModalProps) {
  const [prefs, setPrefs] = useState<SkillPreferences>({
    ...member.skillPreferences,
  });
  const [saving, setSaving] = useState(false);

  const normalizeBucket = (val: number) => (val <= 2 ? 1 : val >= 4 ? 5 : 3);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(member.id, prefs);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/40 p-4 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative w-full max-w-lg rounded-3xl border border-[#E8E0D4] bg-[#FAF7F2] p-6 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-[#78716C] hover:bg-[#EDE6DA] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 className="text-lg font-semibold text-[#292524]">
          {member.name}&apos;s Task Affinity
        </h2>
        <p className="mt-1 text-xs text-[#78716C]">
          KinFlow boosts categories you enjoy and shields you from tasks that drain you.
        </p>

        <div className="mt-4 space-y-2.5">
          {TASK_CATEGORIES.map((cat: TaskCategory) => {
            const meta = CATEGORY_META[cat];
            const current = normalizeBucket(prefs[cat] ?? 3);
            return (
              <div
                key={cat}
                className="flex flex-col gap-2 rounded-2xl border border-[#E8E0D4] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-xs font-semibold text-[#292524]">
                    {meta.label}
                  </p>
                  <p className="text-[11px] text-[#8C837A]">
                    {meta.description}
                  </p>
                </div>

                <div className="flex shrink-0 gap-1.5">
                  {LEVELS.map((lvl) => {
                    const selected = current === lvl.value;
                    return (
                      <button
                        key={lvl.value}
                        type="button"
                        onClick={() =>
                          setPrefs((prev) => ({ ...prev, [cat]: lvl.value }))
                        }
                        className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                          selected
                            ? lvl.activeClass
                            : "border-[#E8E0D4] bg-[#FAF7F2] text-[#78716C] hover:border-[#CFC5B6]"
                        }`}
                      >
                        {lvl.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-[#E5DDD0] bg-white px-4 py-2 text-xs font-semibold text-[#57534E] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#557761] px-5 py-2 text-xs font-semibold text-white hover:bg-[#466451] disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {saving ? "Rebalancing…" : "Save & Rebalance"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
