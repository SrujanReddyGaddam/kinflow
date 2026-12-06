"use client";

import { motion } from "framer-motion";
import { Sparkles, SlidersHorizontal, BatteryCharging } from "lucide-react";
import { DailyCheckInDTO, HarmonyPulse, MemberDTO, MOOD_META } from "@/lib/types";

interface HarmonyPulseHeaderProps {
  householdName: string;
  pulse: HarmonyPulse;
  activeMember: MemberDTO;
  activeCheckIn?: DailyCheckInDTO;
  checkInOpen: boolean;
  onToggleCheckIn: () => void;
  aiMode: "openai" | "deterministic";
}

export function HarmonyPulseHeader({
  householdName,
  pulse,
  activeMember,
  activeCheckIn,
  checkInOpen,
  onToggleCheckIn,
  aiMode,
}: HarmonyPulseHeaderProps) {
  const statusStyles = {
    in_flow: {
      ring: "#557761",
      glow: "rgba(85, 119, 97, 0.16)",
      pillBg: "bg-[#E6EFE9] text-[#35634A] border-[#CBE0D2]",
      bgGradient: "from-[#FFFFFF] via-[#FAFBF9] to-[#F1F6F2]",
    },
    gentle_rebalance: {
      ring: "#C47457",
      glow: "rgba(196, 116, 87, 0.16)",
      pillBg: "bg-[#F6EAE3] text-[#9A4E34] border-[#E6CFC3]",
      bgGradient: "from-[#FFFFFF] via-[#FCF9F6] to-[#F8F0EB]",
    },
    rest_mode: {
      ring: "#58678C",
      glow: "rgba(88, 103, 140, 0.16)",
      pillBg: "bg-[#ECEFF6] text-[#41517A] border-[#D0D7EA]",
      bgGradient: "from-[#FFFFFF] via-[#F9FAFC] to-[#EEF1F7]",
    },
  }[pulse.status];

  const energy = activeCheckIn?.energyLevel ?? 65;
  const mood = activeCheckIn?.mood ?? "steady";
  const moodInfo = MOOD_META[mood];
  const freeMins = activeCheckIn?.availableMinutes ?? 45;

  return (
    <section
      className={`relative overflow-hidden rounded-3xl border border-[#E8E0D4] bg-gradient-to-br ${statusStyles.bgGradient} p-5 sm:p-6 shadow-[0_6px_28px_rgba(41,37,36,0.04)]`}
    >
      {/* Subtle organic wave decoration */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -bottom-10 h-44 w-64 opacity-25"
        viewBox="0 0 260 160"
        fill="none"
      >
        <path
          d="M10 110 C 60 65, 110 140, 170 85 C 205 55, 230 70, 255 45"
          stroke={statusStyles.ring}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M25 135 C 75 90, 130 155, 190 105 C 220 80, 240 90, 260 72"
          stroke={statusStyles.ring}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeDasharray="4 6"
        />
      </svg>

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {/* Animated Organic Harmony Ring */}
          <div className="relative flex h-18 w-18 shrink-0 items-center justify-center">
            <motion.div
              animate={{
                scale: [1, 1.09, 1],
                opacity: [0.55, 0.25, 0.55],
              }}
              transition={{
                duration: 4.5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="absolute inset-0 rounded-full"
              style={{ backgroundColor: statusStyles.glow }}
            />
            <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke="#EAE3D8"
                strokeWidth="5"
              />
              <motion.circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke={statusStyles.ring}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 26}
                initial={{ strokeDashoffset: 2 * Math.PI * 26 }}
                animate={{
                  strokeDashoffset:
                    2 * Math.PI * 26 * (1 - pulse.harmonyScore / 100),
                }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <Sparkles
                className="h-4 w-4"
                style={{ color: statusStyles.ring }}
              />
              <span className="text-[10px] font-semibold tracking-wide text-[#57534E]">
                PULSE
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium tracking-wide text-[#78716C] uppercase">
                {householdName}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusStyles.pillBg}`}
              >
                {pulse.headline}
              </span>
              <span className="hidden sm:inline-flex items-center rounded-full bg-[#F3EDE4] px-2 py-0.5 text-[10px] font-medium text-[#78716C]">
                {aiMode === "openai" ? "AI Copilot" : "Smart Engine"}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#292524]">
              Hi {activeMember.name}, here&apos;s your calm focus.
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-[#57534E]">
              {pulse.subtext}
            </p>
          </div>
        </div>

        {/* Right: Active member battery pill + Check-In trigger */}
        <div className="flex flex-wrap items-center gap-2.5 sm:flex-col sm:items-end">
          <div className="flex items-center gap-2 rounded-2xl border border-[#E8E0D4] bg-white/85 px-3 py-1.5 text-xs text-[#57534E] backdrop-blur-sm">
            <BatteryCharging className="h-3.5 w-3.5 text-[#557761]" />
            <span className="font-semibold text-[#292524]">{energy}%</span>
            <span className="text-[#D6CEC2]">•</span>
            <span>
              {moodInfo.emoji} {moodInfo.label}
            </span>
            <span className="text-[#D6CEC2]">•</span>
            <span>{freeMins >= 120 ? "2hr+" : `${freeMins}m`} free</span>
          </div>

          <button
            type="button"
            onClick={onToggleCheckIn}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#557761] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#466451] active:scale-[0.98] cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {checkInOpen ? "Hide Check-In" : "10-Sec Battery Check-In"}
          </button>
        </div>
      </div>
    </section>
  );
}
