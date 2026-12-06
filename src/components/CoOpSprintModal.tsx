"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  X,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Users,
  Sparkles,
  PartyPopper,
} from "lucide-react";
import { MemberDTO, TaskDTO } from "@/lib/types";

interface CoOpSprintModalProps {
  members: MemberDTO[];
  tasks: TaskDTO[];
  onCompleteTask: (taskId: string, memberId: string) => Promise<void>;
  onSendHighFive: (
    fromMemberId: string,
    toMemberId: string,
    message: string
  ) => Promise<void>;
  onClose: () => void;
}

const SPRINT_DURATION_SECONDS = 15 * 60;

export function CoOpSprintModal({
  members,
  tasks,
  onCompleteTask,
  onSendHighFive,
  onClose,
}: CoOpSprintModalProps) {
  const microTasks = tasks.filter(
    (t) =>
      t.status !== "completed" &&
      t.estimatedMinutes <= 25
  );

  // Selected task ID per member
  const [picks, setPicks] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    const used = new Set<string>();
    for (const m of members.slice(0, 3)) {
      const own = microTasks.find(
        (t) => t.assignedToMemberId === m.id && !used.has(t.id)
      );
      const fallback = microTasks.find((t) => !used.has(t.id));
      const pick = own ?? fallback;
      if (pick) {
        initial[m.id] = pick.id;
        used.add(pick.id);
      }
    }
    return initial;
  });

  const [phase, setPhase] = useState<"setup" | "running" | "celebrate">(
    "setup"
  );
  const [secondsLeft, setSecondsLeft] = useState(SPRINT_DURATION_SECONDS);
  const [paused, setPaused] = useState(false);
  const [completedInSprint, setCompletedInSprint] = useState<
    Record<string, boolean>
  >({});
  const [highFiveSent, setHighFiveSent] = useState(false);

  const activeParticipants = members.filter((m) => Boolean(picks[m.id]));

  useEffect(() => {
    if (phase !== "running" || paused) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setPhase("celebrate");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, paused]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const progress = 1 - secondsLeft / SPRINT_DURATION_SECONDS;

  const handleCheckOff = async (memberId: string) => {
    const taskId = picks[memberId];
    if (!taskId || completedInSprint[memberId]) return;

    await onCompleteTask(taskId, memberId);
    const updated = { ...completedInSprint, [memberId]: true };
    setCompletedInSprint(updated);

    if (activeParticipants.every((m) => updated[m.id])) {
      setPhase("celebrate");
    }
  };

  const handleMutualHighFive = async () => {
    if (activeParticipants.length >= 2) {
      await onSendHighFive(
        activeParticipants[0].id,
        activeParticipants[1].id,
        "Crushed our 15-min Co-Op Household Reset together! 🙌✨"
      );
      setHighFiveSent(true);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/40 p-4 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[#E8E0D4] bg-[#FAF7F2] p-6 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Co-Op Sprint"
          className="absolute right-4 top-4 rounded-full p-2 text-[#78716C] hover:bg-[#EDE6DA] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E6EFE9] text-[#35634A]">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#557761]">
              Co-Op Sprint Mode
            </p>
            <h2 className="text-xl font-semibold text-[#292524]">
              15-Min Household Reset
            </h2>
          </div>
        </div>

        {phase === "setup" && (
          <div className="space-y-4">
            <p className="text-sm text-[#57534E]">
              Pick parallel micro-tasks together, hit start, and knock out a calm
              15-minute reset side by side.
            </p>

            <div className="space-y-3">
              {members.map((member) => (
                <div
                  key={member.id}
                  className="rounded-2xl border border-[#E8E0D4] bg-white p-3.5"
                >
                  <div className="mb-2 flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: member.avatarColor }}
                    />
                    <span className="text-xs font-semibold text-[#292524]">
                      {member.name}
                    </span>
                    <span className="text-[11px] text-[#8C837A]">
                      ({member.role})
                    </span>
                  </div>

                  <select
                    value={picks[member.id] ?? ""}
                    onChange={(e) =>
                      setPicks((prev) => ({
                        ...prev,
                        [member.id]: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#292524] focus:border-[#557761] focus:outline-none"
                  >
                    <option value="">Sitting this sprint out</option>
                    {microTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} ({t.estimatedMinutes}m)
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-2xl border border-[#E5DDD0] bg-white px-4 py-2.5 text-xs font-semibold text-[#57534E] hover:bg-[#F3ECE2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={activeParticipants.length < 1}
                onClick={() => {
                  setSecondsLeft(SPRINT_DURATION_SECONDS);
                  setPaused(false);
                  setCompletedInSprint({});
                  setPhase("running");
                }}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#557761] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#466451] disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Start Shared 15:00 Timer
              </button>
            </div>
          </div>
        )}

        {phase === "running" && (
          <div className="space-y-5">
            {/* Shared Countdown Ring */}
            <div className="flex flex-col items-center justify-center rounded-3xl border border-[#E8E0D4] bg-white py-6">
              <div className="relative flex h-36 w-36 items-center justify-center">
                <svg className="h-36 w-36 -rotate-90" viewBox="0 0 120 120">
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#EFE8DC"
                    strokeWidth="8"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#557761"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 52}
                    strokeDashoffset={2 * Math.PI * 52 * progress}
                    className="transition-all duration-700"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold tabular-nums text-[#292524]">
                    {mins}:{secs}
                  </span>
                  <span className="text-[11px] font-medium text-[#78716C]">
                    {paused ? "Paused" : "Working together"}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] px-3.5 py-2 text-xs font-semibold text-[#292524] hover:bg-[#EFE8DC] cursor-pointer"
                >
                  {paused ? (
                    <>
                      <Play className="h-3.5 w-3.5" /> Resume
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSecondsLeft(SPRINT_DURATION_SECONDS)}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] px-3.5 py-2 text-xs font-medium text-[#57534E] hover:bg-[#EFE8DC] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </button>
              </div>
            </div>

            {/* Parallel Participant Lanes */}
            <div className="space-y-2.5">
              {activeParticipants.map((member) => {
                const task = tasks.find((t) => t.id === picks[member.id]);
                const done = Boolean(completedInSprint[member.id]);
                return (
                  <div
                    key={member.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                      done
                        ? "border-[#CBE0D2] bg-[#EBF3EE]"
                        : "border-[#E8E0D4] bg-white"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                        style={{ backgroundColor: member.avatarColor }}
                      >
                        {member.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#292524]">
                          {member.name}
                        </p>
                        <p
                          className={`truncate text-xs ${
                            done
                              ? "line-through text-[#4A6B56]"
                              : "text-[#57534E]"
                          }`}
                        >
                          {task?.title ?? "Micro-task"}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={done}
                      onClick={() => handleCheckOff(member.id)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        done
                          ? "bg-[#557761] text-white"
                          : "border border-[#557761] text-[#35634A] hover:bg-[#E6EFE9]"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {done ? "Done!" : "Complete"}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPhase("celebrate")}
                className="text-xs font-semibold text-[#557761] hover:underline cursor-pointer"
              >
                Finish Sprint Early →
              </button>
            </div>
          </div>
        )}

        {phase === "celebrate" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center rounded-3xl border border-[#CBE0D2] bg-gradient-to-b from-[#F2F8F4] to-white p-8 text-center"
          >
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-3xl bg-[#E3F0E7] text-[#35634A]">
              <PartyPopper className="h-7 w-7" />
            </div>
            <h3 className="text-xl font-bold text-[#292524]">
              Household Reset Complete!
            </h3>
            <p className="mt-1.5 max-w-sm text-sm text-[#57534E]">
              Amazing teamwork — knocking out parallel resets together keeps the
              home feeling calm and shared.
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {activeParticipants.length >= 2 && (
                <button
                  type="button"
                  disabled={highFiveSent}
                  onClick={handleMutualHighFive}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#C47457] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#AD6045] disabled:opacity-70 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  {highFiveSent
                    ? "High-Five Gratitude Sent 💛"
                    : "Send Team High-Five"}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-2xl bg-[#557761] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#466451] cursor-pointer"
              >
                Back to Dashboard
              </button>
            </div>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
