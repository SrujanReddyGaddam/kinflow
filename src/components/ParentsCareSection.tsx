"use client";

import { useState } from "react";
import { Heart, Plus, Sparkles, Check, HandHeart } from "lucide-react";
import { MemberDTO, TaskCategory, TaskDTO } from "@/lib/types";

interface ParentsCareSectionProps {
  offlineMembers: MemberDTO[];
  tasks: TaskDTO[];
  activeMember: MemberDTO;
  onLogCare: (payload: {
    caregiverMemberId: string;
    title: string;
    category: TaskCategory;
    estimatedMinutes: number;
  }) => Promise<void>;
  onStepIn: (payload: {
    title: string;
    category: TaskCategory;
    estimatedMinutes: number;
    timeOfDay: "morning" | "midday" | "evening" | "anytime";
  }) => Promise<void>;
  onRecordGratitude: (toMemberId: string, message: string) => Promise<void>;
}

interface QuickLogPreset {
  label: string;
  title: string;
  category: TaskCategory;
  minutes: number;
}

function getPresetsForCaregiver(member: MemberDTO): {
  logs: QuickLogPreset[];
  stepIn: {
    label: string;
    title: string;
    category: TaskCategory;
    minutes: number;
    timeOfDay: "morning" | "midday" | "evening" | "anytime";
  };
} {
  const lower = member.name.toLowerCase();
  if (lower.includes("mom") || lower.includes("amma") || lower.includes("nana lin")) {
    return {
      logs: [
        { label: "Cooked fresh meals", title: "Prepared fresh Indian meals for the family", category: "kitchen", minutes: 45 },
        { label: "Fed Aaryan", title: "Prepared food & patiently fed Aaryan", category: "baby_care", minutes: 40 },
        { label: "Morning tea", title: "Made morning Indian chai for everyone", category: "kitchen", minutes: 15 },
        { label: "Watched Aaryan", title: "Watched & played with Aaryan downstairs", category: "baby_care", minutes: 45 },
      ],
      stepIn: {
        label: "Step in on dinner prep",
        title: "Help Mom with dinner prep & veggies so she gets a break",
        category: "kitchen",
        minutes: 25,
        timeOfDay: "evening",
      },
    };
  }
  return {
    logs: [
      { label: "Cleaned kitchen", title: "Cleaned & maintained the kitchen", category: "kitchen", minutes: 30 },
      { label: "Vacuumed floors", title: "Vacuumed & tidied rooms across floors", category: "cleaning", minutes: 30 },
      { label: "Watched Aaryan", title: "Watched & played with Aaryan downstairs", category: "baby_care", minutes: 45 },
      { label: "Tidied downstairs", title: "Reset downstairs living & play area", category: "cleaning", minutes: 20 },
    ],
    stepIn: {
      label: "Take kitchen & vacuuming tonight",
      title: "Clean kitchen & vacuum main floor tonight so Dad can rest",
      category: "cleaning",
      minutes: 25,
      timeOfDay: "evening",
    },
  };
}

export function ParentsCareSection({
  offlineMembers,
  tasks,
  activeMember,
  onLogCare,
  onStepIn,
  onRecordGratitude,
}: ParentsCareSectionProps) {
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [thankedId, setThankedId] = useState<string | null>(null);

  if (offlineMembers.length === 0) return null;

  const threeDaysAgo = Date.now() - 3 * 24 * 60 * 60 * 1000;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-[#292524]">
              Parents&apos; Care Log &amp; Gratitude
            </h2>
            <span className="rounded-full bg-[#F6EAE3] px-2.5 py-0.5 text-[11px] font-semibold text-[#9A4E34]">
              Offline helpers · Protected
            </span>
          </div>
          <p className="text-xs text-[#78716C]">
            They don&apos;t use the app — log what they handle with 1 tap so we never take their help for granted and remember to step in &amp; say thank you.
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {offlineMembers.map((member) => {
          const presets = getPresetsForCaregiver(member);
          const recentLogs = tasks
            .filter(
              (t) =>
                t.status === "completed" &&
                t.assignedToMemberId === member.id &&
                t.completedAt &&
                new Date(t.completedAt).getTime() >= threeDaysAgo
            )
            .slice(0, 4);

          const customText = customInputs[member.id] ?? "";

          return (
            <div
              key={member.id}
              className="rounded-3xl border border-[#EADBC9] bg-gradient-to-b from-[#FFFDF9] to-[#FAF4EC] p-5 shadow-[0_4px_18px_rgba(41,37,36,0.03)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white shadow-xs"
                    style={{ backgroundColor: member.avatarColor }}
                  >
                    {member.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#292524]">
                      {member.name}
                    </h3>
                    <p className="text-[11px] text-[#78716C]">
                      {recentLogs.length} care moment
                      {recentLogs.length === 1 ? "" : "s"} logged in last 3 days
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyKey === `thank-${member.id}`}
                  onClick={async () => {
                    setBusyKey(`thank-${member.id}`);
                    try {
                      await onRecordGratitude(
                        member.id,
                        `${activeMember.name} thanked ${member.name} in person for taking such good care of us & Aaryan 💛`
                      );
                      setThankedId(member.id);
                      setTimeout(() => setThankedId(null), 2500);
                    } finally {
                      setBusyKey(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E6CBB9] bg-white px-3 py-1.5 text-xs font-semibold text-[#9A4E34] transition hover:border-[#C47457] cursor-pointer"
                >
                  {thankedId === member.id ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Thanked 💛
                    </>
                  ) : (
                    <>
                      <Heart className="h-3.5 w-3.5" /> Thanked in person
                    </>
                  )}
                </button>
              </div>

              {/* 1-Tap Care Logging */}
              <div className="mt-4">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#78716C]">
                  1-Tap Log What {member.name} Handled Today
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {presets.logs.map((preset) => {
                    const key = `${member.id}-${preset.label}`;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        disabled={busyKey === key}
                        onClick={async () => {
                          setBusyKey(key);
                          try {
                            await onLogCare({
                              caregiverMemberId: member.id,
                              title: preset.title,
                              category: preset.category,
                              estimatedMinutes: preset.minutes,
                            });
                          } finally {
                            setBusyKey(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E5D7C6] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#4A4139] transition hover:border-[#557761] hover:bg-[#EEF4F0] disabled:opacity-50 cursor-pointer"
                      >
                        <Plus className="h-3 w-3 text-[#557761]" />
                        {busyKey === key ? "Logging…" : preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Log */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!customText.trim()) return;
                  const key = `custom-${member.id}`;
                  setBusyKey(key);
                  try {
                    await onLogCare({
                      caregiverMemberId: member.id,
                      title: customText.trim(),
                      category: "cleaning",
                      estimatedMinutes: 20,
                    });
                    setCustomInputs((prev) => ({ ...prev, [member.id]: "" }));
                  } finally {
                    setBusyKey(null);
                  }
                }}
                className="mt-2.5 flex gap-1.5"
              >
                <input
                  type="text"
                  value={customText}
                  onChange={(e) =>
                    setCustomInputs((prev) => ({
                      ...prev,
                      [member.id]: e.target.value,
                    }))
                  }
                  placeholder={`Log something else ${member.name} did…`}
                  className="flex-1 rounded-xl border border-[#E5D7C6] bg-white px-3 py-1.5 text-xs text-[#292524] placeholder:text-[#9A9188] focus:border-[#557761] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!customText.trim() || busyKey === `custom-${member.id}`}
                  className="rounded-xl bg-[#557761] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#466451] disabled:opacity-45 cursor-pointer"
                >
                  Log
                </button>
              </form>

              {/* Step In Relief Button */}
              <div className="mt-3.5 border-t border-[#EFE4D6] pt-3">
                <button
                  type="button"
                  disabled={busyKey === `step-${member.id}`}
                  onClick={async () => {
                    setBusyKey(`step-${member.id}`);
                    try {
                      await onStepIn({
                        title: presets.stepIn.title,
                        category: presets.stepIn.category,
                        estimatedMinutes: presets.stepIn.minutes,
                        timeOfDay: presets.stepIn.timeOfDay,
                      });
                    } finally {
                      setBusyKey(null);
                    }
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[#CBE0D2] bg-[#EDF5F0] px-3.5 py-2 text-xs font-semibold text-[#2F5D44] transition hover:bg-[#E1EFE6] cursor-pointer"
                >
                  <HandHeart className="h-3.5 w-3.5" />
                  Step In: {presets.stepIn.label} (adds to my Today)
                </button>
              </div>

              {/* Recent logged items */}
              {recentLogs.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8C837A]">
                    Recently Logged
                  </p>
                  {recentLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-1.5 text-[11px] text-[#57534E] border border-[#EFE6DA]"
                    >
                      <span className="truncate flex items-center gap-1.5">
                        <Sparkles className="h-3 w-3 shrink-0 text-[#C47457]" />
                        {log.title}
                      </span>
                      <span className="shrink-0 text-[10px] text-[#8C837A]">
                        {log.estimatedMinutes}m
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
