"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Heart, Send, Clock, Eye, Sparkles, Pencil } from "lucide-react";
import {
  CATEGORY_META,
  DailyCheckInDTO,
  GratitudePingDTO,
  MemberDTO,
  MOOD_META,
  TaskDTO,
} from "@/lib/types";

interface HouseholdFlowSectionProps {
  activeMember: MemberDTO;
  members: MemberDTO[];
  checkIns: Record<string, DailyCheckInDTO>;
  tasks: TaskDTO[];
  gratitudePings: GratitudePingDTO[];
  onSendGratitude: (toMemberId: string, message: string) => Promise<void>;
  onEditTask: (task: TaskDTO) => void;
}

const QUICK_THANK_YOUS = [
  "Thank you for taking care of this — really appreciate you 💛",
  "Seeing how much you're holding today. Thank you 🌿",
  "You make our home feel lighter. Sending love ✨",
];

export function HouseholdFlowSection({
  activeMember,
  members,
  checkIns,
  tasks,
  gratitudePings,
  onSendGratitude,
  onEditTask,
}: HouseholdFlowSectionProps) {
  const [openComposerFor, setOpenComposerFor] = useState<string | null>(null);
  const [customMessage, setCustomMessage] = useState("");
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const [sentConfirmation, setSentConfirmation] = useState<string | null>(null);

  const otherMembers = members.filter(
    (m) => m.id !== activeMember.id && m.usesApp !== false
  );

  const handleSend = async (toMemberId: string, msg: string) => {
    if (!msg.trim()) return;
    setSendingTo(toMemberId);
    try {
      await onSendGratitude(toMemberId, msg.trim());
      setCustomMessage("");
      setOpenComposerFor(null);
      setSentConfirmation(toMemberId);
      setTimeout(() => setSentConfirmation(null), 2600);
    } finally {
      setSendingTo(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#292524]">
            Household Flow
          </h2>
          <p className="text-xs text-[#78716C]">
            Supportive visibility into what everyone&apos;s carrying — zero scoreboards.
          </p>
        </div>
      </div>

      {/* Partner / Family Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {otherMembers.map((member) => {
          const ci = checkIns[member.id];
          const mood = ci?.mood ?? "steady";
          const moodInfo = MOOD_META[mood];
          const energy = ci?.energyLevel ?? 65;
          const memberTasks = tasks.filter(
            (t) =>
              t.assignedToMemberId === member.id &&
              (t.status === "suggested" || t.status === "in_progress")
          );
          const composerOpen = openComposerFor === member.id;
          const justSent = sentConfirmation === member.id;

          return (
            <div
              key={member.id}
              className="rounded-3xl border border-[#E8E0D4] bg-white p-5 shadow-[0_4px_18px_rgba(41,37,36,0.03)]"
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
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-[#292524]">
                        {member.name}
                      </h3>
                      <span className="rounded-full bg-[#F5F0E8] px-2 py-0.5 text-[10px] font-medium text-[#78716C]">
                        {member.role}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#78716C]">
                      <span>
                        {moodInfo.emoji} {moodInfo.label}
                      </span>
                      <span>•</span>
                      <span>{energy}% battery</span>
                      {ci?.availableMinutes !== undefined && (
                        <>
                          <span>•</span>
                          <span>
                            {ci.availableMinutes >= 120
                              ? "2hr+"
                              : `${ci.availableMinutes}m`}{" "}
                            pocket
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setOpenComposerFor(composerOpen ? null : member.id)
                  }
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-[#EAD4C6] bg-[#FDF5F0] px-3 py-1.5 text-xs font-semibold text-[#A85A3C] transition hover:border-[#C47457] hover:bg-[#FAF0E8] active:scale-[0.98] cursor-pointer"
                >
                  <Heart className="h-3.5 w-3.5" />
                  {justSent ? "Sent 💛" : "Appreciate"}
                </button>
              </div>

              {ci?.notes && (
                <p className="mt-3 rounded-2xl bg-[#FAF7F2] px-3 py-2 text-xs italic text-[#6B635B]">
                  &ldquo;{ci.notes}&rdquo;
                </p>
              )}

              {/* 1-Tap Appreciation Drawer */}
              <AnimatePresence>
                {composerOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-3 space-y-2 rounded-2xl border border-[#EFE3DA] bg-[#FCF7F3] p-3">
                      <p className="text-[11px] font-semibold text-[#8E523A]">
                        Send a quick appreciation to {member.name}:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_THANK_YOUS.map((preset, i) => (
                          <button
                            key={i}
                            type="button"
                            disabled={sendingTo === member.id}
                            onClick={() => handleSend(member.id, preset)}
                            className="rounded-xl border border-[#E8D2C3] bg-white px-2.5 py-1 text-left text-[11px] text-[#5C4438] transition hover:border-[#C47457] cursor-pointer"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-1.5 pt-1">
                        <input
                          type="text"
                          value={customMessage}
                          onChange={(e) => setCustomMessage(e.target.value)}
                          placeholder={`Write a warm note to ${member.name}…`}
                          className="flex-1 rounded-xl border border-[#E5D5C8] bg-white px-3 py-1.5 text-xs text-[#292524] focus:border-[#C47457] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={
                            sendingTo === member.id || !customMessage.trim()
                          }
                          onClick={() => handleSend(member.id, customMessage)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#C47457] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#AE6146] disabled:opacity-50 cursor-pointer"
                        >
                          <Send className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* What they are handling today */}
              <div className="mt-4 space-y-2">
                {memberTasks.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[#E8E0D4] px-3.5 py-3 text-xs text-[#8C837A]">
                    {energy < 35 || mood === "overwhelmed"
                      ? `Protected rest window — KinFlow is keeping ${member.name}'s plate clear.`
                      : `Open bandwidth — no active tasks assigned right now.`}
                  </p>
                ) : (
                  memberTasks.map((task) => {
                    const cat = CATEGORY_META[task.category];
                    return (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-2 rounded-2xl bg-[#FAF7F2] px-3.5 py-2.5 border border-[#F0E9DD]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[#292524]">
                            {task.title}
                          </p>
                          <div className="mt-1 flex items-center gap-1.5">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}
                            >
                              {cat.shortLabel}
                            </span>
                            {task.isInvisibleLabor && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-[#60497A]">
                                <Eye className="h-2.5 w-2.5" />
                                Invisible
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#78716C]">
                            <Clock className="h-3 w-3" />
                            {task.estimatedMinutes}m
                          </span>
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            title="Edit task"
                            aria-label={`Edit ${task.title}`}
                            className="rounded-lg p-1 text-[#9A9188] transition hover:bg-[#EDE6DA] hover:text-[#292524] cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Warm Gratitude Wall */}
      {gratitudePings.length > 0 && (
        <div className="rounded-3xl border border-[#E8E0D4] bg-[#FCF9F4] p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#78716C]">
            <Sparkles className="h-3.5 w-3.5 text-[#C47457]" />
            Recent Appreciation Moments
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {gratitudePings.slice(0, 6).map((ping) => (
              <div
                key={ping.id}
                className="rounded-2xl border border-[#EDE5D9] bg-white px-3.5 py-3 text-xs"
              >
                <p className="leading-relaxed text-[#292524]">{ping.message}</p>
                <p className="mt-1.5 text-[11px] font-medium text-[#8C837A]">
                  {ping.fromMemberName} → {ping.toMemberName}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
