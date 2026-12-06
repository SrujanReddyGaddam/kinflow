"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  Sparkles,
  Trash2,
  Check,
  X,
} from "lucide-react";
import { HOUSEHOLD_TEMPLATES, HouseholdTemplate } from "@/lib/templates";
import {
  AVATAR_PALETTE,
  CATEGORY_META,
  DashboardPayload,
  DEFAULT_SKILL_PREFERENCES,
  SkillPreferences,
  TASK_CATEGORIES,
  TaskCategory,
} from "@/lib/types";

interface OnboardingFlowProps {
  onComplete: (dashboard: DashboardPayload) => void;
  onCancel?: () => void;
}

interface DraftMember {
  name: string;
  role: string;
  avatarColor: string;
  skillPreferences: SkillPreferences;
}

const PREF_BUTTONS = [
  { label: "Drain Me", value: 1, active: "bg-[#F6E8E1] text-[#9A4E34] border-[#DFC0B2]" },
  { label: "Don't Mind", value: 3, active: "bg-[#F2EFE9] text-[#4A4641] border-[#D3CBBF]" },
  { label: "Enjoy", value: 5, active: "bg-[#E6EFE9] text-[#2F5D44] border-[#BDD6C5]" },
];

export function OnboardingFlow({ onComplete, onCancel }: OnboardingFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedTemplate, setSelectedTemplate] = useState<HouseholdTemplate>(
    HOUSEHOLD_TEMPLATES[0]
  );
  const [householdName, setHouseholdName] = useState("Our Family Home");
  const [members, setMembers] = useState<DraftMember[]>(() =>
    HOUSEHOLD_TEMPLATES[0].defaultMembers.map((m) => ({
      ...m,
      skillPreferences: { ...m.skillPreferences },
    }))
  );
  const [activeMatrixIdx, setActiveMatrixIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectTemplate = (tpl: HouseholdTemplate) => {
    setSelectedTemplate(tpl);
    setMembers(
      tpl.defaultMembers.map((m) => ({
        ...m,
        skillPreferences: { ...m.skillPreferences },
      }))
    );
    setActiveMatrixIdx(0);
  };

  const addMember = () => {
    if (members.length >= 5) return;
    setMembers((prev) => [
      ...prev,
      {
        name: "",
        role: "Partner",
        avatarColor: AVATAR_PALETTE[prev.length % AVATAR_PALETTE.length],
        skillPreferences: { ...DEFAULT_SKILL_PREFERENCES },
      },
    ]);
  };

  const removeMember = (idx: number) => {
    if (members.length <= 1) return;
    setMembers((prev) => prev.filter((_, i) => i !== idx));
    setActiveMatrixIdx(0);
  };

  const updateSkill = (memberIdx: number, cat: TaskCategory, value: number) => {
    setMembers((prev) =>
      prev.map((m, i) =>
        i === memberIdx
          ? {
              ...m,
              skillPreferences: { ...m.skillPreferences, [cat]: value },
            }
          : m
      )
    );
  };

  const handleFinish = async () => {
    setError(null);
    const cleanedMembers = members.map((m, idx) => ({
      ...m,
      name: m.name.trim() || `Member ${idx + 1}`,
      role: m.role.trim() || "Partner",
    }));

    setSubmitting(true);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: householdName.trim() || "Our Home",
          templateId: selectedTemplate.id,
          members: cleanedMembers,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.dashboard) {
        throw new Error(data.error || "Could not create household");
      }
      onComplete(data.dashboard);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const currentMatrixMember = members[activeMatrixIdx] ?? members[0];
  const normalizeBucket = (v: number) => (v <= 2 ? 1 : v >= 4 ? 5 : 3);

  return (
    <div className="min-h-screen bg-[#FAF7F2] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative rounded-3xl border border-[#E8E0D4] bg-white p-6 sm:p-8 shadow-[0_12px_40px_rgba(41,37,36,0.06)]"
        >
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Return to current household"
              className="absolute right-5 top-5 rounded-full p-2 text-[#78716C] hover:bg-[#F3EDE4] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {/* Brand & Step Progress */}
          <div className="mb-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E6EFE9] px-3 py-1 text-xs font-semibold text-[#35634A]">
              <Sparkles className="h-3.5 w-3.5" />
              KinFlow · 60-Second Setup
            </div>
            <div className="mt-4 flex items-center gap-2">
              {[1, 2, 3].map((s) => (
                <div
                  key={s}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    s <= step ? "bg-[#557761]" : "bg-[#EDE6DA]"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Step 1: Template & Household Name */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#292524]">
                  Choose your household rhythm
                </h1>
                <p className="mt-1 text-sm text-[#57534E]">
                  Pick a starter blueprint — we&apos;ll preload 15+ realistic
                  tasks including invisible mental load so you don&apos;t start
                  from scratch.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#57534E]">
                  Household Name
                </label>
                <input
                  type="text"
                  value={householdName}
                  onChange={(e) => setHouseholdName(e.target.value)}
                  placeholder="e.g., The Rivera-Chen Home"
                  className="w-full rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] px-4 py-3 text-sm text-[#292524] focus:border-[#557761] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid gap-3">
                {HOUSEHOLD_TEMPLATES.map((tpl) => {
                  const active = selectedTemplate.id === tpl.id;
                  const invisibleCount = tpl.tasks.filter(
                    (t) => t.isInvisibleLabor
                  ).length;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectTemplate(tpl)}
                      className={`flex items-start gap-4 rounded-2xl border p-4 text-left transition cursor-pointer ${
                        active
                          ? "border-[#557761] bg-[#F2F7F4] ring-2 ring-[#557761]/15"
                          : "border-[#E8E0D4] bg-white hover:border-[#D2C7B8]"
                      }`}
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FAF7F2] text-2xl">
                        {tpl.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#292524]">
                            {tpl.name}
                          </h3>
                          {active && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#557761] text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#57534E]">
                          {tpl.tagline}
                        </p>
                        <p className="mt-2 text-[11px] font-medium text-[#78716C]">
                          {tpl.tasks.length} starter tasks · {invisibleCount}{" "}
                          invisible mental-load items included
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#557761] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#466451] cursor-pointer"
                >
                  Next: Family Members
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Family Members */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#292524]">
                  Who shares the home?
                </h1>
                <p className="mt-1 text-sm text-[#57534E]">
                  Add partners, parents, or grandparents who pitch in.
                </p>
              </div>

              <div className="space-y-3">
                {members.map((m, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#E8E0D4] bg-[#FAF7F2] p-3"
                  >
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                      style={{ backgroundColor: m.avatarColor }}
                    >
                      {(m.name || `M${idx + 1}`).slice(0, 1).toUpperCase()}
                    </div>
                    <input
                      type="text"
                      value={m.name}
                      onChange={(e) =>
                        setMembers((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Name"
                      className="min-w-[120px] flex-1 rounded-xl border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#292524] focus:border-[#557761] focus:outline-none"
                    />
                    <select
                      value={m.role}
                      onChange={(e) =>
                        setMembers((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, role: e.target.value } : item
                          )
                        )
                      }
                      className="rounded-xl border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#57534E] focus:border-[#557761] focus:outline-none"
                    >
                      <option value="Partner">Partner</option>
                      <option value="Parent">Parent</option>
                      <option value="Grandparent">Grandparent</option>
                      <option value="Caregiver">Caregiver</option>
                      <option value="Housemate">Housemate</option>
                    </select>
                    {members.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeMember(idx)}
                        aria-label="Remove member"
                        className="rounded-xl p-2 text-[#8C837A] hover:bg-[#EFE6DB] hover:text-[#9A4E34] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {members.length < 5 && (
                <button
                  type="button"
                  onClick={addMember}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-dashed border-[#CFC5B6] px-4 py-2 text-xs font-semibold text-[#57534E] hover:border-[#557761] hover:text-[#35634A] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add another person
                </button>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E5DDD0] px-4 py-2.5 text-xs font-semibold text-[#57534E] hover:bg-[#F5F0E8] cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMatrixIdx(0);
                    setStep(3);
                  }}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#557761] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#466451] cursor-pointer"
                >
                  Next: Preference Matrix
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Quick Skill & Preference Matrix */}
          {step === 3 && currentMatrixMember && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#292524]">
                  What feels light vs. draining?
                </h1>
                <p className="mt-1 text-sm text-[#57534E]">
                  Quickly tap each member&apos;s natural affinities so KinFlow
                  routes chores toward flow instead of friction.
                </p>
              </div>

              {/* Member Tabs */}
              <div className="flex flex-wrap gap-2">
                {members.map((m, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveMatrixIdx(idx)}
                    className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      activeMatrixIdx === idx
                        ? "border-[#557761] bg-[#E6EFE9] text-[#2F5D44]"
                        : "border-[#E8E0D4] bg-[#FAF7F2] text-[#57534E]"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: m.avatarColor }}
                    />
                    {m.name.trim() || `Member ${idx + 1}`}
                  </button>
                ))}
              </div>

              {/* Category Ratings */}
              <div className="space-y-2.5">
                {TASK_CATEGORIES.map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const val = normalizeBucket(
                    currentMatrixMember.skillPreferences[cat] ?? 3
                  );
                  return (
                    <div
                      key={cat}
                      className="flex flex-col gap-2 rounded-2xl border border-[#E8E0D4] bg-[#FAF7F2] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-xs font-semibold text-[#292524]">
                          {meta.label}
                        </p>
                        <p className="text-[11px] text-[#8C837A]">
                          {meta.description}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        {PREF_BUTTONS.map((btn) => (
                          <button
                            key={btn.value}
                            type="button"
                            onClick={() =>
                              updateSkill(activeMatrixIdx, cat, btn.value)
                            }
                            className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                              val === btn.value
                                ? btn.active
                                : "border-[#E5DDD0] bg-white text-[#78716C] hover:border-[#CFC5B6]"
                            }`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {error && (
                <p className="rounded-2xl bg-[#F6E8E1] px-4 py-2.5 text-xs font-medium text-[#9A4E34]">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E5DDD0] px-4 py-2.5 text-xs font-semibold text-[#57534E] hover:bg-[#F5F0E8] cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleFinish}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#557761] px-6 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#466451] disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  {submitting
                    ? "Balancing your home…"
                    : "Launch KinFlow Dashboard"}
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
