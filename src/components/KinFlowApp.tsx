"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Pencil,
  Plus,
  RefreshCw,
  Sliders,
  Sparkles,
  Timer,
  Wand2,
} from "lucide-react";
import {
  CATEGORY_META,
  DashboardPayload,
  MoodState,
  SkillPreferences,
  TaskDTO,
} from "@/lib/types";
import { HarmonyPulseHeader } from "./HarmonyPulseHeader";
import { DailyCheckInCard } from "./DailyCheckInCard";
import { TaskCard } from "./TaskCard";
import { GratitudeNudgeCard } from "./GratitudeNudgeCard";
import { HouseholdFlowSection } from "./HouseholdFlowSection";
import { QuickAddBar } from "./QuickAddBar";
import { CoOpSprintModal } from "./CoOpSprintModal";
import { PreferencesModal } from "./PreferencesModal";
import { OnboardingFlow } from "./OnboardingFlow";
import { TaskEditorModal, TaskEditorSavePayload } from "./TaskEditorModal";

interface KinFlowAppProps {
  initialDashboard: DashboardPayload | null;
}

export function KinFlowApp({ initialDashboard }: KinFlowAppProps) {
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(
    initialDashboard
  );
  const [showOnboarding, setShowOnboarding] = useState(!initialDashboard);
  const [activeMemberId, setActiveMemberId] = useState<string>(
    initialDashboard?.members[0]?.id ?? ""
  );
  const [checkInOpen, setCheckInOpen] = useState(true);
  const [showSprintModal, setShowSprintModal] = useState(false);
  const [showPrefsModal, setShowPrefsModal] = useState(false);
  const [taskEditorState, setTaskEditorState] = useState<{
    mode: "create" | "edit";
    task: TaskDTO | null;
  } | null>(null);
  const [showDeferredDrawer, setShowDeferredDrawer] = useState(false);
  const [dismissedNudges, setDismissedNudges] = useState<Record<string, boolean>>({});
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [isRebalancing, setIsRebalancing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3600);
  };

  const activeMember = useMemo(() => {
    if (!dashboard) return null;
    return (
      dashboard.members.find((m) => m.id === activeMemberId) ??
      dashboard.members[0] ??
      null
    );
  }, [dashboard, activeMemberId]);

  if (showOnboarding || !dashboard || !activeMember) {
    return (
      <OnboardingFlow
        onCancel={dashboard ? () => setShowOnboarding(false) : undefined}
        onComplete={(newDashboard) => {
          setDashboard(newDashboard);
          setActiveMemberId(newDashboard.members[0]?.id ?? "");
          setShowOnboarding(false);
          setCheckInOpen(true);
          flashToast(`Welcome to ${newDashboard.household.name} 🌿`);
        }}
      />
    );
  }

  const activeCheckIn = dashboard.todayCheckIns[activeMember.id];
  const privateNudge = !dismissedNudges[activeMember.id]
    ? dashboard.gratitudeNudges[activeMember.id]
    : null;

  const myFocusTasks = dashboard.tasks.filter(
    (t) =>
      t.assignedToMemberId === activeMember.id &&
      (t.status === "suggested" || t.status === "in_progress")
  );

  const deferredOrPoolTasks = dashboard.tasks.filter(
    (t) => t.status === "deferred" || t.status === "unassigned"
  );

  const completedTodayCount = dashboard.tasks.filter((t) => {
    if (t.status !== "completed" || !t.completedAt) return false;
    const completedDate = new Date(t.completedAt).toDateString();
    return completedDate === new Date().toDateString();
  }).length;

  const handleCheckInSubmit = async (payload: {
    memberId: string;
    energyLevel: number;
    mood: MoodState;
    availableMinutes: number;
    notes: string;
  }) => {
    setIsCheckingIn(true);
    try {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          householdId: dashboard.household.id,
          ...payload,
        }),
      });
      const data = await res.json();
      if (res.ok && data.dashboard) {
        setDashboard(data.dashboard);
        flashToast(
          payload.energyLevel < 35 || payload.mood === "overwhelmed"
            ? `Burnout shield active for ${activeMember.name} — today's load rebalanced gently 🫧`
            : `Updated ${activeMember.name}'s battery & rebalanced the household ✨`
        );
      }
    } finally {
      setIsCheckingIn(false);
    }
  };

  const handleCompleteTask = async (taskId: string, overrideMemberId?: string) => {
    setBusyTaskId(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId: overrideMemberId ?? activeMember.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.dashboard) {
        setDashboard(data.dashboard);
        flashToast("Checked off — weighted effort credited silently 🌿");
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleMercyPass = async (taskId: string) => {
    setBusyTaskId(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}/mercy-pass`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: activeMember.id }),
      });
      const data = await res.json();
      if (res.ok && data.dashboard) {
        setDashboard(data.dashboard);
        flashToast(
          "Zero-guilt pass logged — we softened today's load and handled the handoff 🤍"
        );
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleClaimDeferredTask = async (task: TaskDTO) => {
    setBusyTaskId(task.id);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "suggested",
          assignedToMemberId: activeMember.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.dashboard) {
        setDashboard(data.dashboard);
        flashToast(`Added "${task.title}" to ${activeMember.name}'s focus`);
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleQuickAdd = async (text: string) => {
    const res = await fetch("/api/tasks/quick-add", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        householdId: dashboard.household.id,
        text,
      }),
    });
    const data = await res.json();
    if (res.ok && data.dashboard) {
      setDashboard(data.dashboard);
      return {
        parsedTasks: data.parsedTasks as TaskDTO[],
        usedAI: Boolean(data.usedAI),
      };
    }
    return null;
  };

  const handleSendGratitude = async (
    toMemberId: string,
    message: string,
    fromOverride?: string
  ) => {
    const res = await fetch("/api/gratitude", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        householdId: dashboard.household.id,
        fromMemberId: fromOverride ?? activeMember.id,
        toMemberId,
        message,
      }),
    });
    const data = await res.json();
    if (res.ok && data.dashboard) {
      setDashboard(data.dashboard);
      flashToast("Warm appreciation sent 💛");
    }
  };

  const handleSaveSkills = async (
    memberId: string,
    skillPreferences: SkillPreferences
  ) => {
    const res = await fetch(`/api/members/${memberId}/skills`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        householdId: dashboard.household.id,
        skillPreferences,
      }),
    });
    const data = await res.json();
    if (res.ok && data.dashboard) {
      setDashboard(data.dashboard);
      flashToast("Preferences updated & household rebalanced ✨");
    }
  };

  const handleCreateSimpleTask = async (payload: TaskEditorSavePayload) => {
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        householdId: dashboard.household.id,
        ...payload,
      }),
    });
    const data = await res.json();
    if (res.ok && data.dashboard) {
      setDashboard(data.dashboard);
      flashToast(
        payload.assignedToMemberId
          ? `Added "${payload.title}" directly ✨`
          : `Added "${payload.title}" & balanced across the home 🌿`
      );
    }
  };

  const handleEditTask = async (
    taskId: string,
    payload: TaskEditorSavePayload
  ) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        rebalanceIfAuto: payload.assignedToMemberId === null,
      }),
    });
    const data = await res.json();
    if (res.ok && data.dashboard) {
      setDashboard(data.dashboard);
      flashToast(`Updated "${payload.title}"`);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (res.ok && data.dashboard) {
      setDashboard(data.dashboard);
      flashToast("Task removed cleanly");
    }
  };

  const handleManualRebalance = async () => {
    setIsRebalancing(true);
    try {
      const res = await fetch("/api/rebalance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ householdId: dashboard.household.id }),
      });
      const data = await res.json();
      if (res.ok && data.dashboard) {
        setDashboard(data.dashboard);
        flashToast("Rebalanced suggestions across today's energy pockets 🌿");
      }
    } finally {
      setIsRebalancing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-32">
      {/* Sleek Sticky Top Bar + Demo Mode Family Persona Switcher */}
      <header className="sticky top-0 z-30 border-b border-[#E8E0D4] bg-[#FAF7F2]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
          {/* Logo */}
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#557761] text-white shadow-xs">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-[#292524]">
                KinFlow
              </span>
              <span className="ml-2 hidden xl:inline-block rounded-full bg-[#EFE8DC] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6B635B]">
                Harmony Engine
              </span>
            </div>
          </div>

          {/* Demo Persona Switcher ("Switch Family Member") */}
          <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-[#E5DDD0] bg-white p-1 shadow-2xs">
            <span className="hidden lg:inline-block px-2 text-[10px] font-semibold uppercase tracking-wider text-[#8C837A]">
              Viewing as:
            </span>
            {dashboard.members.map((member) => {
              const selected = member.id === activeMember.id;
              const ci = dashboard.todayCheckIns[member.id];
              const energy = ci?.energyLevel ?? 65;
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setActiveMemberId(member.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    selected
                      ? "bg-[#292524] text-white shadow-xs"
                      : "text-[#57534E] hover:bg-[#F5F0E8]"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-white/40"
                    style={{ backgroundColor: member.avatarColor }}
                  />
                  <span>{member.name}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                      selected
                        ? "bg-white/20 text-white"
                        : energy < 35
                          ? "bg-[#F6E8E1] text-[#9A4E34]"
                          : "bg-[#F2EDE5] text-[#78716C]"
                    }`}
                  >
                    {energy}%
                  </span>
                </button>
              );
            })}
          </div>

          {/* Utility Triggers */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSprintModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBE0D2] bg-[#EBF3EE] px-3 py-1.5 text-xs font-semibold text-[#2F5D44] transition hover:bg-[#DFECE4] cursor-pointer"
            >
              <Timer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">15m Co-Op Sprint</span>
              <span className="sm:hidden">Sprint</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPrefsModal(true)}
              title="Task preferences & affinities"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#F5F0E8] cursor-pointer"
            >
              <Sliders className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Affinity</span>
            </button>

            <button
              type="button"
              onClick={() => setShowOnboarding(true)}
              title="Start 60-second household onboarding wizard"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#F5F0E8] cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Setup</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl space-y-6 px-4 pt-6 sm:px-6">
        {/* 1. Household Harmony Pulse Header */}
        <HarmonyPulseHeader
          householdName={dashboard.household.name}
          pulse={dashboard.harmonyPulse}
          activeMember={activeMember}
          activeCheckIn={activeCheckIn}
          checkInOpen={checkInOpen}
          onToggleCheckIn={() => setCheckInOpen((o) => !o)}
          aiMode={dashboard.aiMode}
        />

        {/* 2. 10-Second Daily Battery & Mood Check-In */}
        <AnimatePresence>
          {checkInOpen && (
            <DailyCheckInCard
              member={activeMember}
              initialCheckIn={activeCheckIn}
              isSubmitting={isCheckingIn}
              onSubmit={handleCheckInSubmit}
            />
          )}
        </AnimatePresence>

        {/* 3. Private Micro-Gratitude Nudge (only shown to OTHER members when someone carried >65% over 3 days) */}
        {privateNudge && (
          <GratitudeNudgeCard
            nudge={privateNudge}
            onSendPreset={(toId, msg) => handleSendGratitude(toId, msg)}
            onDismiss={() =>
              setDismissedNudges((prev) => ({
                ...prev,
                [activeMember.id]: true,
              }))
            }
          />
        )}

        {/* 4. My Focus Today */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-[#292524]">
                  {activeMember.name}&apos;s Focus Today
                </h2>
                <span className="rounded-full bg-[#E6EFE9] px-2.5 py-0.5 text-xs font-semibold text-[#35634A]">
                  {myFocusTasks.length} right-sized
                </span>
                {completedTodayCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F0E8] px-2.5 py-0.5 text-xs font-medium text-[#6B635B]">
                    <CheckCircle2 className="h-3 w-3 text-[#557761]" />
                    {completedTodayCount} done today
                  </span>
                )}
              </div>
              <p className="text-xs text-[#78716C]">
                Calm, right-sized picks matched to your energy pocket and 14-day rhythm.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTaskEditorState({ mode: "create", task: null })}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-[#557761] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#466451] active:scale-[0.98] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Task
              </button>

              <button
                type="button"
                disabled={isRebalancing}
                onClick={handleManualRebalance}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E5DDD0] bg-white px-3.5 py-2 text-xs font-medium text-[#57534E] transition hover:bg-[#F5F0E8] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRebalancing ? "animate-spin" : ""}`}
                />
                Rebalance Flow
              </button>
            </div>
          </div>

          {myFocusTasks.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#DDD3C5] bg-white/70 p-8 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6EFE9] text-[#35634A]">
                <Coffee className="h-6 w-6" />
              </div>
              <h3 className="text-base font-semibold text-[#292524]">
                Your plate is clear right now, {activeMember.name}
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#78716C]">
                {activeCheckIn &&
                (activeCheckIn.energyLevel < 35 ||
                  activeCheckIn.mood === "overwhelmed")
                  ? "Burnout protection is active — heavier chores have been paused or shifted so you can rest."
                  : "Everything for your current time window is handled. Enjoy the breathing room or pick something gently from the shared pool below."}
              </p>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <AnimatePresence mode="popLayout">
                {myFocusTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    isBusy={busyTaskId === task.id}
                    onComplete={(id) => handleCompleteTask(id)}
                    onMercyPass={handleMercyPass}
                    onEdit={(t) => setTaskEditorState({ mode: "edit", task: t })}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}

          {/* Collapsible Gently Deferred / Shared Pool */}
          {deferredOrPoolTasks.length > 0 && (
            <div className="rounded-3xl border border-[#E8E0D4] bg-[#F7F3EC] px-4 py-3.5">
              <button
                type="button"
                onClick={() => setShowDeferredDrawer((v) => !v)}
                className="flex w-full items-center justify-between text-left text-xs font-semibold text-[#57534E] cursor-pointer"
              >
                <span>
                  Paused &amp; Shared Pool ({deferredOrPoolTasks.length} gentle
                  items tucked away)
                </span>
                {showDeferredDrawer ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>

              <AnimatePresence>
                {showDeferredDrawer && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {deferredOrPoolTasks.map((task) => {
                        const cat = CATEGORY_META[task.category];
                        return (
                          <div
                            key={task.id}
                            className="flex items-center justify-between gap-2 rounded-2xl border border-[#E8E0D4] bg-white px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[#292524]">
                                {task.title}
                              </p>
                              <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[#78716C]">
                                <span
                                  className={`rounded-full border px-2 py-0.5 font-medium ${cat.badgeClass}`}
                                >
                                  {cat.shortLabel}
                                </span>
                                <span className="inline-flex items-center gap-0.5">
                                  <Clock className="h-2.5 w-2.5" />
                                  {task.estimatedMinutes}m
                                </span>
                                <span className="capitalize">
                                  · {task.status}
                                </span>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setTaskEditorState({ mode: "edit", task })
                                }
                                title="Edit task"
                                aria-label={`Edit ${task.title}`}
                                className="rounded-xl p-1.5 text-[#8C837A] transition hover:bg-[#F3EDE4] hover:text-[#292524] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busyTaskId === task.id}
                                onClick={() => handleClaimDeferredTask(task)}
                                className="inline-flex items-center gap-1 rounded-xl border border-[#D8CEBF] bg-[#FAF7F2] px-2.5 py-1.5 text-[11px] font-semibold text-[#46574C] hover:border-[#557761] hover:bg-[#E6EFE9] cursor-pointer"
                              >
                                <Plus className="h-3 w-3" />
                                Pick up
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* 5. Household Flow (Partner/Family Supportive View + Gratitude Stream) */}
        <HouseholdFlowSection
          activeMember={activeMember}
          members={dashboard.members}
          checkIns={dashboard.todayCheckIns}
          tasks={dashboard.tasks}
          gratitudePings={dashboard.gratitudePings}
          onSendGratitude={(toId, msg) => handleSendGratitude(toId, msg)}
          onEditTask={(t) => setTaskEditorState({ mode: "edit", task: t })}
        />
      </main>

      {/* Floating Gentle Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed right-4 top-20 z-40 max-w-sm rounded-2xl border border-[#CBE0D2] bg-[#292524] px-4 py-3 text-xs font-medium text-[#FAF7F2] shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sticky Bottom Natural Language Quick-Add Bar */}
      <QuickAddBar onQuickAdd={handleQuickAdd} />

      {/* Modals */}
      {showSprintModal && (
        <CoOpSprintModal
          members={dashboard.members}
          tasks={dashboard.tasks}
          onCompleteTask={(taskId, memberId) =>
            handleCompleteTask(taskId, memberId)
          }
          onSendHighFive={(fromId, toId, msg) =>
            handleSendGratitude(toId, msg, fromId)
          }
          onClose={() => setShowSprintModal(false)}
        />
      )}

      {showPrefsModal && (
        <PreferencesModal
          member={activeMember}
          onSave={handleSaveSkills}
          onClose={() => setShowPrefsModal(false)}
        />
      )}

      {taskEditorState && (
        <TaskEditorModal
          mode={taskEditorState.mode}
          task={taskEditorState.task}
          members={dashboard.members}
          activeMemberId={activeMember.id}
          onSave={(payload) =>
            taskEditorState.mode === "create"
              ? handleCreateSimpleTask(payload)
              : handleEditTask(taskEditorState.task!.id, payload)
          }
          onDelete={
            taskEditorState.mode === "edit" ? handleDeleteTask : undefined
          }
          onClose={() => setTaskEditorState(null)}
        />
      )}
    </div>
  );
}
