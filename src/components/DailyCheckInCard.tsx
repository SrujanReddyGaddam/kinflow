"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Battery, Clock, Sparkles, Check } from "lucide-react";
import {
  DailyCheckInDTO,
  MemberDTO,
  MOOD_META,
  MOOD_STATES,
  MoodState,
} from "@/lib/types";

interface DailyCheckInCardProps {
  member: MemberDTO;
  initialCheckIn?: DailyCheckInDTO;
  isSubmitting: boolean;
  onSubmit: (payload: {
    memberId: string;
    energyLevel: number;
    mood: MoodState;
    availableMinutes: number;
    notes: string;
  }) => Promise<void>;
}

const TIME_POCKETS = [
  { label: "15m", value: 15 },
  { label: "30m", value: 30 },
  { label: "1hr", value: 60 },
  { label: "2hr+", value: 120 },
];

export function DailyCheckInCard({
  member,
  initialCheckIn,
  isSubmitting,
  onSubmit,
}: DailyCheckInCardProps) {
  const [energyLevel, setEnergyLevel] = useState(
    initialCheckIn?.energyLevel ?? 65
  );
  const [mood, setMood] = useState<MoodState>(
    initialCheckIn?.mood ?? "steady"
  );
  const [availableMinutes, setAvailableMinutes] = useState(
    initialCheckIn?.availableMinutes ?? 45
  );
  const [notes, setNotes] = useState(initialCheckIn?.notes ?? "");
  const [justSaved, setJustSaved] = useState(false);

  // Sync local sliders whenever the active persona switches
  useEffect(() => {
    setEnergyLevel(initialCheckIn?.energyLevel ?? 65);
    setMood(initialCheckIn?.mood ?? "steady");
    setAvailableMinutes(initialCheckIn?.availableMinutes ?? 45);
    setNotes(initialCheckIn?.notes ?? "");
    setJustSaved(false);
  }, [member.id, initialCheckIn]);

  const isProtectionZone = energyLevel < 35 || mood === "overwhelmed";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit({
      memberId: member.id,
      energyLevel,
      mood,
      availableMinutes,
      notes,
    });
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2400);
  };

  return (
    <motion.form
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22 }}
      onSubmit={handleSave}
      className="rounded-3xl border border-[#E8E0D4] bg-white p-5 sm:p-6 shadow-[0_6px_24px_rgba(41,37,36,0.04)]"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#292524]">
            {member.name}&apos;s 10-Second Battery &amp; Mood Check-In
          </h2>
          <p className="text-xs text-[#78716C]">
            Be honest — KinFlow silently adjusts today&apos;s flow to protect your energy.
          </p>
        </div>
        {isProtectionZone && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5CFC4] bg-[#F7ECE6] px-3 py-1 text-xs font-medium text-[#9A4E34]">
            <Sparkles className="h-3.5 w-3.5" />
            Burnout shield active (1.8× soft protection)
          </span>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-12">
        {/* Energy Slider */}
        <div className="md:col-span-5 rounded-2xl bg-[#FAF7F2] p-4 border border-[#EFE8DC]">
          <div className="mb-2.5 flex items-center justify-between">
            <label
              htmlFor="energy-slider"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#57534E]"
            >
              <Battery className="h-4 w-4 text-[#557761]" />
              Energy Battery
            </label>
            <span
              className={`text-sm font-bold ${
                energyLevel < 35
                  ? "text-[#B85D3E]"
                  : energyLevel >= 70
                    ? "text-[#3E6B4F]"
                    : "text-[#57534E]"
              }`}
            >
              {energyLevel}%
            </span>
          </div>
          <input
            id="energy-slider"
            type="range"
            min={10}
            max={100}
            step={5}
            value={energyLevel}
            onChange={(e) => setEnergyLevel(Number(e.target.value))}
            className="kinflow-slider w-full cursor-pointer"
            style={{
              background: `linear-gradient(to right, #C47457 0%, #D9A76A 35%, #557761 100%)`,
            }}
          />
          <div className="mt-2 flex justify-between text-[11px] text-[#78716C]">
            <span>10% Low</span>
            <span>50% Steady</span>
            <span>100% Full</span>
          </div>
        </div>

        {/* Mood Selector */}
        <div className="md:col-span-4 rounded-2xl bg-[#FAF7F2] p-4 border border-[#EFE8DC]">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[#57534E]">
            Current Mood
          </p>
          <div className="grid grid-cols-2 gap-2">
            {MOOD_STATES.map((m) => {
              const info = MOOD_META[m];
              const selected = mood === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition cursor-pointer ${
                    selected
                      ? `${info.tone} ring-2 ring-[#557761]/25 shadow-xs`
                      : "border-[#E8E0D4] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                  }`}
                >
                  <span className="text-sm">{info.emoji}</span>
                  <span>{info.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Free Time Pocket */}
        <div className="md:col-span-3 rounded-2xl bg-[#FAF7F2] p-4 border border-[#EFE8DC]">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#57534E]">
            <Clock className="h-3.5 w-3.5 text-[#58678C]" />
            Free Pocket
          </p>
          <div className="grid grid-cols-2 gap-2">
            {TIME_POCKETS.map((pocket) => {
              const selected = availableMinutes === pocket.value;
              return (
                <button
                  key={pocket.value}
                  type="button"
                  onClick={() => setAvailableMinutes(pocket.value)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                    selected
                      ? "border-[#58678C] bg-[#ECEFF6] text-[#3A4A70] shadow-xs"
                      : "border-[#E8E0D4] bg-white text-[#57534E] hover:border-[#CFC5B6]"
                  }`}
                >
                  {pocket.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Note + Submit */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional note for your family (e.g., 'Back-to-back calls till 4pm')"
          className="flex-1 rounded-2xl border border-[#E8E0D4] bg-[#FAF7F2] px-4 py-2.5 text-xs text-[#292524] placeholder:text-[#9A9188] focus:border-[#557761] focus:bg-white focus:outline-none"
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#557761] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#466451] disabled:opacity-60 active:scale-[0.98] cursor-pointer"
        >
          {justSaved ? (
            <>
              <Check className="h-4 w-4" />
              Flow Rebalanced
            </>
          ) : isSubmitting ? (
            "Rebalancing…"
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              Save &amp; Rebalance Today
            </>
          )}
        </button>
      </div>
    </motion.form>
  );
}
