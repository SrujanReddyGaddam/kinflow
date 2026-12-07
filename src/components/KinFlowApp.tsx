"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BatteryCharging,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Eye,
  HeartHandshake,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Users,
  Wand2,
} from "lucide-react";
import {
  CATEGORY_META,
  DashboardPayload,
  MOOD_META,
  MoodState,
  SkillPreferences,
  TaskBucket,
  TaskCategory,
  TaskDTO,
  TIME_OF_DAY_META,
  TIME_OF_DAY_SLOTS,
  TimeOfDaySlot,
} from "@/lib/types";
import {
  computeTaskImportanceScore,
  getCurrentTimeOfDaySlot,
  isFinancialOrTimeSensitive,
} from "@/lib/ai-balancer";
import { DailyCheckInCard } from "./DailyCheckInCard";
import { TaskCard } from "./TaskCard";
import { GratitudeNudgeCard } from "./GratitudeNudgeCard";
import { HouseholdFlowSection } from "./HouseholdFlowSection";
import { ParentsCareSection } from "./ParentsCareSection";
import { DirectQuickAddOptions, UnifiedQuickAdd } from "./UnifiedQuickAdd";
import { CoOpSprintModal } from "./CoOpSprintModal";
import { PreferencesModal } from "./PreferencesModal";
import { OnboardingFlow } from "./OnboardingFlow";
import { TaskEditorModal, TaskEditorSavePayload } from "./TaskEditorModal";

interface KinFlowAppProps {
  initialDashboard: DashboardPayload | null;
}

type ActiveTab = "today" | "family" | "supplies" | "completed";

export function KinFlowApp({ initialDashboard }: KinFlowAppProps) {
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(
    initialDashboard
  );
  const [showOnboarding, setShowOnboarding] = useState(!initialDashboard);

  const appMembers = useMemo(
    () =>
      (dashboard?.members ?? []).filter((m) => m.usesApp !== false),
    [dashboard]
  );

  const offlineMembers = useMemo(
    () =>
      (dashboard?.members ?? []).filter((m) => m.usesApp === false),
    [dashboard]
  );

  const [activeMemberId, setActiveMemberId] = useState<string>(
    initialDashboard?.members.find((m) => m.usesApp !== false)?.id ??
      initialDashboard?.members[0]?.id ??
      ""
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("today");
  const [todayScope, setTodayScope] = useState<"mine" | "both">("mine");
  // Resolve local wall-clock Time-of-Day slot after mount to prevent UTC vs local SSR hydration mismatch
  const [currentSlot, setCurrentSlot] = useState<TimeOfDaySlot | null>(null);
  useEffect(() => {
    setCurrentSlot(getCurrentTimeOfDaySlot());
  }, []);
  // Collapsed by default so tasks are immediately above the fold!
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [showSprintModal, setShowSprintModal] = useState(false);
  const [showPrefsModal, setShowPrefsModal] = useState(false);
  const [taskEditorState, setTaskEditorState] = useState<{
    mode: "create" | "edit";
    task: TaskDTO | null;
    defaultBucket?: TaskBucket;
  } | null>(null);
  const [showPoolDrawer, setShowPoolDrawer] = useState(false);
  const [dismissedNudges, setDismissedNudges] = useState<Record<string, boolean>>({});
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [isRebalancing, setIsRebalancing] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    undoTaskId?: string;
  } | null>(null);

  const flashToast = (message: string, undoTaskId?: string) => {
    setToast({ message, undoTaskId });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4500);
  };

  const activeMember = useMemo(() => {
    if (!dashboard) return null;
    const pool = appMembers.length > 0 ? appMembers : dashboard.members;
    return pool.find((m) => m.id === activeMemberId) ?? pool[0] ?? null;
  }, [dashboard, appMembers, activeMemberId]);

  const partnerMember = useMemo(() => {
    if (!activeMember) return null;
    return appMembers.find((m) => m.id !== activeMember.id) ?? null;
  }, [appMembers, activeMember]);

  if (showOnboarding || !dashboard || !activeMember) {
    return (
      <OnboardingFlow
        onCancel={dashboard ? () => setShowOnboarding(false) : undefined}
        onComplete={(newDashboard) => {
          setDashboard(newDashboard);
          setActiveMemberId(
            newDashboard.members.find((m) => m.usesApp !== false)?.id ??
              newDashboard.members[0]?.id ??
              ""
          );
          setShowOnboarding(false);
          setCheckInOpen(false);
          flashToast(`Welcome to ${newDashboard.household.name} 🌿`);
        }}
      />
    );
  }

  const memberNameMap = new Map(dashboard.members.map((m) => [m.id, m]));
  const activeCheckIn = dashboard.todayCheckIns[activeMember.id];
  const activeEnergy = activeCheckIn?.energyLevel ?? 65;
  const activeMood = activeCheckIn?.mood ?? "steady";
  const activeMoodInfo = MOOD_META[activeMood];
  const activeMins = activeCheckIn?.availableMinutes ?? 45;

  const privateNudge = !dismissedNudges[activeMember.id]
    ? dashboard.gratitudeNudges[activeMember.id]
    : null;

  // Today's active tasks (either just activeMember or both active app users)
  const visibleTodayTasks = dashboard.tasks.filter(
    (t) =>
      t.bucket !== "supplies_research" &&
      (t.status === "suggested" || t.status === "in_progress") &&
      (todayScope === "both"
        ? t.assignedToMemberId !== null
        : t.assignedToMemberId === activeMember.id)
  );

  // Separate Daily Duties (shown by Time of Day, current window first!)
  // from One-Time Tasks (sorted by Priority + Financial/Return importance + Deadline!)
  const dailyDutiesToday = visibleTodayTasks.filter(
    (t) => t.recurrence === "daily"
  );
  const oneTimeTasksToday = visibleTodayTasks
    .filter((t) => t.recurrence !== "daily")
    .sort((a, b) => computeTaskImportanceScore(b) - computeTaskImportanceScore(a));

  const orderedSlots: TimeOfDaySlot[] = currentSlot
    ? [currentSlot, ...TIME_OF_DAY_SLOTS.filter((s) => s !== currentSlot)]
    : [...TIME_OF_DAY_SLOTS];

  // Unassigned or paused routine tasks
  const poolRoutineTasks = dashboard.tasks
    .filter(
      (t) =>
        t.bucket !== "supplies_research" &&
        (t.status === "deferred" || t.status === "unassigned")
    )
    .sort((a, b) => computeTaskImportanceScore(b) - computeTaskImportanceScore(a));

  // Supplies, Costco, & Baby Research bucket (active items)
  const suppliesResearchTasks = dashboard.tasks
    .filter((t) => t.bucket === "supplies_research" && t.status !== "completed")
    .sort((a, b) => computeTaskImportanceScore(b) - computeTaskImportanceScore(a));

  // All completed tasks (sorted newest first)
  const completedTasks = dashboard.tasks
    .filter((t) => t.status === "completed")
    .sort((a, b) => {
      const ta = a.completedAt ? new Date(a.completedAt).getTime() : 0;
      const tb = b.completedAt ? new Date(b.completedAt).getTime() : 0;
      return tb - ta;
    });

  // Group Daily Duties by Time of Day with current window first
  const groupedDailyBySlot = orderedSlots
    .map((slot) => ({
      slot,
      isNow: slot === currentSlot,
      meta: TIME_OF_DAY_META[slot],
      items: dailyDutiesToday.filter((t) => (t.timeOfDay || "anytime") === slot),
    }))
    .filter((g) => g.items.length > 0);

  const pulseTone = {
    in_flow: "bg-[#E6EFE9] text-[#2F5D44] border-[#CBE0D2]",
    gentle_rebalance: "bg-[#F6EAE3] text-[#9A4E34] border-[#E6CFC3]",
    rest_mode: "bg-[#ECEFF6] text-[#41517A] border-[#D0D7EA]",
  }[dashboard.harmonyPulse.status];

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
        setCheckInOpen(false);
        flashToast(
          payload.energyLevel < 35 || payload.mood === "overwhelmed"
            ? `Burnout shield active for ${activeMember.name} — today's load rebalanced gently 🫧`
            : `Updated ${activeMember.name}'s battery & rebalanced today ✨`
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
        flashToast("Checked off — saved in Completed", taskId);
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleReopenTask = async (taskId: string) => {
    setBusyTaskId(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reopen: true }),
      });
      const data = await res.json();
      if (res.ok && data.dashboard) {
        setDashboard(data.dashboard);
        flashToast("Restored back to active list");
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
        const updatedTask = (data.dashboard as DashboardPayload).tasks.find(
          (t) => t.id === taskId
        );
        const newOwner = updatedTask?.assignedToMemberId
          ? memberNameMap.get(updatedTask.assignedToMemberId)?.name
          : null;
        flashToast(
          newOwner
            ? `Passed gently → offered to ${newOwner} with Bonus Appreciation 🤍`
            : "Paused gently in the Shared Pool — zero guilt 🤍"
        );
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleHandToPartner = async (taskId: string, partnerId: string) => {
    setBusyTaskId(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "suggested",
          assignedToMemberId: partnerId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.dashboard) {
        setDashboard(data.dashboard);
        const partnerName = memberNameMap.get(partnerId)?.name ?? "partner";
        flashToast(`Handed over to ${partnerName}'s Today list`);
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleMoveToToday = async (task: TaskDTO) => {
    setBusyTaskId(task.id);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bucket: "routine",
          status: "suggested",
          assignedToMemberId: activeMember.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.dashboard) {
        setDashboard(data.dashboard);
        flashToast(`Added "${task.title}" to ${activeMember.name}'s Today`);
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleQuickAddDirect = async (
    opts: DirectQuickAddOptions,
    bucket: TaskBucket = "routine"
  ) => {
    const financial = isFinancialOrTimeSensitive(opts.title);
    const effectivePriority =
      opts.priority === "normal" && financial ? "critical" : opts.priority;

    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        householdId: dashboard.household.id,
        title: opts.title,
        category:
          bucket === "supplies_research"
            ? "errands"
            : financial
              ? "admin_mental_load"
              : "kitchen",
        estimatedMinutes: 15,
        urgency:
          effectivePriority === "critical" || Boolean(opts.dueDate)
            ? "now"
            : bucket === "supplies_research"
              ? "flexible"
              : "today",
        priority: effectivePriority,
        dueDate: opts.dueDate,
        timeOfDay: opts.timeOfDay,
        recurrence: opts.recurrence,
        bucket,
        isInvisibleLabor: bucket === "supplies_research" || financial,
        // Let KinFlow auto-balance daily duties & financial tasks if unassigned, or keep in Supplies
        assignedToMemberId:
          bucket === "supplies_research" ? null : activeMember.id,
      }),
    });
    const data = await res.json();
    if (res.ok && data.dashboard) {
      setDashboard(data.dashboard);
      flashToast(
        bucket === "supplies_research"
          ? `Saved "${opts.title}" to Supplies & Research`
          : opts.recurrence === "daily"
            ? `Added Daily ${opts.timeOfDay} duty "${opts.title}" ✨`
            : financial
              ? `Added "${opts.title}" as High/Financial priority ✨`
              : `Added "${opts.title}" to Today`
      );
    }
  };

  const handleCreateFullTask = async (payload: TaskEditorSavePayload) => {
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
      flashToast(`Added "${payload.title}" ✨`);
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
        rebalanceIfAuto:
          payload.bucket === "routine" && payload.assignedToMemberId === null,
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
      flashToast("Task removed");
    }
  };

  const handleSmartSplit = async (text: string) => {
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

  const handleLogCaregiverWork = async (payload: {
    caregiverMemberId: string;
    title: string;
    category: TaskCategory;
    estimatedMinutes: number;
  }) => {
    const res = await fetch("/api/care-log", {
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
      const name = memberNameMap.get(payload.caregiverMemberId)?.name ?? "Family";
      flashToast(`Logged ${name}'s care with gratitude 💛`);
    }
  };

  const handleStepInForParent = async (payload: {
    title: string;
    category: TaskCategory;
    estimatedMinutes: number;
    timeOfDay: TimeOfDaySlot;
  }) => {
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        householdId: dashboard.household.id,
        title: payload.title,
        category: payload.category,
        estimatedMinutes: payload.estimatedMinutes,
        urgency: "today",
        timeOfDay: payload.timeOfDay,
        recurrence: "none",
        bucket: "routine",
        isInvisibleLabor: false,
        assignedToMemberId: activeMember.id,
      }),
    });
    const data = await res.json();
    if (res.ok && data.dashboard) {
      setDashboard(data.dashboard);
      setActiveTab("today");
      flashToast(`Added to ${activeMember.name}'s Today — stepping in gently 🌿`);
    }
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
      flashToast("Gratitude recorded 💛");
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
      flashToast("Preferences updated & rebalanced ✨");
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
        flashToast("Rebalanced today's routines across your energy pockets 🌿");
      }
    } finally {
      setIsRebalancing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-16">
      {/* Clean Single-Row Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[#E8E0D4] bg-[#FAF7F2]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
          {/* Brand + Household Name */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#557761] text-white shadow-xs">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-[#292524]">
                KinFlow
              </p>
              <p className="text-[11px] leading-tight text-[#78716C]">
                {dashboard.household.name}
              </p>
            </div>
          </div>

          {/* Active App Users Switcher (only Srujan & Sumarika — never offline parents) */}
          <div className="flex items-center gap-1 rounded-2xl border border-[#E5DDD0] bg-white p-1 shadow-2xs">
            {(appMembers.length > 0 ? appMembers : dashboard.members).map(
              (member) => {
                const selected = member.id === activeMember.id;
                const ci = dashboard.todayCheckIns[member.id];
                const energy = ci?.energyLevel ?? 65;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setActiveMemberId(member.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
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
                      className={`rounded-full px-1.5 text-[10px] ${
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
              }
            )}
          </div>

          {/* Compact Utility Actions */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSprintModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBE0D2] bg-[#EBF3EE] px-3 py-1.5 text-xs font-semibold text-[#2F5D44] transition hover:bg-[#DFECE4] cursor-pointer"
            >
              <Timer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">15m Sprint</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPrefsModal(true)}
              title="Task preferences & affinities"
              className="inline-flex items-center gap-1 rounded-xl border border-[#E5DDD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#F5F0E8] cursor-pointer"
            >
              <Sliders className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Preferences</span>
            </button>

            <button
              type="button"
              onClick={() => setShowOnboarding(true)}
              title="Create or switch household template"
              className="inline-flex items-center gap-1 rounded-xl border border-[#E5DDD0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#F5F0E8] cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">New</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 pt-4 sm:px-6">
        {/* Compact 1-Line Harmony & Battery Strip (Keeps Tasks Above the Fold!) */}
        <section className="rounded-3xl border border-[#E8E0D4] bg-white px-4 py-3 shadow-[0_3px_14px_rgba(41,37,36,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${pulseTone}`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {dashboard.harmonyPulse.headline}
              </span>

              <div className="flex items-center gap-1.5 text-xs text-[#57534E]">
                <BatteryCharging className="h-3.5 w-3.5 text-[#557761]" />
                <span className="font-semibold text-[#292524]">
                  {activeMember.name}: {activeEnergy}%
                </span>
                <span className="text-[#D6CEC2]">•</span>
                <span>
                  {activeMoodInfo.emoji} {activeMoodInfo.label}
                </span>
                <span className="text-[#D6CEC2]">•</span>
                <span>
                  {activeMins >= 120 ? "2hr+" : `${activeMins}m`} free
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCheckInOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[#D8CEBF] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#292524] transition hover:border-[#557761] hover:bg-[#EEF4F0] cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#557761]" />
                {checkInOpen ? "Close Check-In" : "Update Battery"}
              </button>
            </div>
          </div>

          <AnimatePresence>
            {checkInOpen && (
              <div className="mt-4 border-t border-[#F0E9DD] pt-4">
                <DailyCheckInCard
                  member={activeMember}
                  initialCheckIn={activeCheckIn}
                  isSubmitting={isCheckingIn}
                  onSubmit={handleCheckInSubmit}
                />
              </div>
            )}
          </AnimatePresence>
        </section>

        {/* Private Gratitude & Step-In Nudge (works for both Partner AND Mom/Dad!) */}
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

        {/* Clear 4-Tab Navigation */}
        <nav
          aria-label="KinFlow Views"
          className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-[#E8E0D4] bg-[#F3EDE4] p-1.5"
        >
          {[
            {
              id: "today" as ActiveTab,
              label: "Today",
              count: visibleTodayTasks.length,
              icon: CalendarClock,
            },
            {
              id: "family" as ActiveTab,
              label:
                offlineMembers.length > 0 ? "Family & Parents" : "Family Flow",
              count: offlineMembers.length + (partnerMember ? 1 : 0),
              icon: Users,
            },
            {
              id: "supplies" as ActiveTab,
              label: "Supplies & Research",
              count: suppliesResearchTasks.length,
              icon: ShoppingBag,
            },
            {
              id: "completed" as ActiveTab,
              label: "Completed",
              count: completedTasks.length,
              icon: CheckCircle2,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-white text-[#292524] shadow-xs"
                    : "text-[#6B635B] hover:text-[#292524]"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    active ? "text-[#557761]" : "text-[#8C837A]"
                  }`}
                />
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                    active
                      ? "bg-[#E6EFE9] text-[#2F5D44]"
                      : "bg-[#E8E0D4] text-[#6B635B]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* ================= TAB 1: TODAY (One-Time Priorities + Time-of-Day Daily Duties) ================= */}
        {activeTab === "today" && (
          <section className="space-y-6">
            {/* Unified Quick-Add Bar with One-Time vs Daily Duty + Priority + Deadline */}
            <UnifiedQuickAdd
              placeholder="Add a one-time task (bill, return, errand) or daily duty… (Enter)"
              defaultBucket="routine"
              onDirectAdd={(opts) => handleQuickAddDirect(opts, "routine")}
              onSmartSplit={handleSmartSplit}
              onOpenDetails={() =>
                setTaskEditorState({
                  mode: "create",
                  task: null,
                  defaultBucket: "routine",
                })
              }
            />

            {/* Header Row + My View / Both of Us Scope Switch */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <h1 className="text-lg font-semibold text-[#292524]">
                    {todayScope === "both"
                      ? "Today Together (Srujan & Sumarika)"
                      : `${activeMember.name}'s Day`}
                  </h1>
                  <p className="text-xs text-[#78716C]">
                    One-time deadlines &amp; financial items rank first · Daily duties follow the time of day.
                  </p>
                </div>

                {appMembers.length > 1 && (
                  <div className="inline-flex rounded-xl border border-[#E5DDD0] bg-[#F3EDE4] p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setTodayScope("mine")}
                      className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                        todayScope === "mine"
                          ? "bg-white text-[#292524] shadow-2xs"
                          : "text-[#6B635B]"
                      }`}
                    >
                      Mine
                    </button>
                    <button
                      type="button"
                      onClick={() => setTodayScope("both")}
                      className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                        todayScope === "both"
                          ? "bg-white text-[#292524] shadow-2xs"
                          : "text-[#6B635B]"
                      }`}
                    >
                      Both of Us
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {offlineMembers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("family")}
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-[#EAD4C6] bg-[#FDF5F0] px-3 py-1.5 text-xs font-semibold text-[#9A4E34] hover:bg-[#FAF0E8] cursor-pointer"
                  >
                    <HeartHandshake className="h-3.5 w-3.5" />
                    Log Mom &amp; Dad&apos;s Care
                  </button>
                )}

                <button
                  type="button"
                  disabled={isRebalancing}
                  onClick={handleManualRebalance}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E5DDD0] bg-white px-3 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#F5F0E8] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isRebalancing ? "animate-spin" : ""}`}
                  />
                  Auto-Assign
                </button>
              </div>
            </div>

            {visibleTodayTasks.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#DDD3C5] bg-white/80 p-8 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6EFE9] text-[#35634A]">
                  <Coffee className="h-6 w-6" />
                </div>
                <h2 className="text-base font-semibold text-[#292524]">
                  All clear for now, {activeMember.name}
                </h2>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#78716C]">
                  Your current time window is clear. Add a one-time task or daily duty above, or step in to relieve Mom &amp; Dad.
                </p>
              </div>
            ) : (
              <div className="space-y-7">
                {/* SECTION A: ONE-TIME PRIORITIES & DEADLINES (Returns, Bills, Financial rank first!) */}
                {oneTimeTasksToday.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-[#EAD9CE] pb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-base">📌</span>
                        <h2 className="text-sm font-semibold text-[#292524]">
                          One-Time Priorities &amp; Deadlines
                        </h2>
                        <span className="hidden sm:inline text-xs text-[#8C837A]">
                          Ranked by financial/return urgency, deadline &amp; time
                        </span>
                      </div>
                      <span className="rounded-full bg-[#F7ECE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#9A4E34]">
                        {oneTimeTasksToday.length} item
                        {oneTimeTasksToday.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <AnimatePresence mode="popLayout">
                        {oneTimeTasksToday.map((task) => {
                          const owner = task.assignedToMemberId
                            ? memberNameMap.get(task.assignedToMemberId) ?? null
                            : null;
                          const otherPartner =
                            appMembers.find((m) => m.id !== owner?.id) ??
                            partnerMember;
                          return (
                            <TaskCard
                              key={task.id}
                              task={task}
                              assignee={owner}
                              showAssigneeBadge={todayScope === "both"}
                              partner={otherPartner}
                              isBusy={busyTaskId === task.id}
                              onComplete={(id) => handleCompleteTask(id)}
                              onMercyPass={handleMercyPass}
                              onHandToPartner={handleHandToPartner}
                              onEdit={(t) =>
                                setTaskEditorState({ mode: "edit", task: t })
                              }
                            />
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </div>
                )}

                {/* SECTION B: DAILY DUTIES BY TIME OF DAY (Current time window surfaces first!) */}
                {groupedDailyBySlot.length > 0 && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-semibold uppercase tracking-wide text-[#57534E]">
                          Daily Duties · Ordered by Time of Day
                        </h2>
                      </div>
                    </div>

                    {groupedDailyBySlot.map(({ slot, isNow, meta, items }) => (
                      <div key={slot} className="space-y-3">
                        <div className="flex items-center justify-between border-b border-[#ECE4D8] pb-1.5">
                          <div className="flex items-center gap-2">
                            <span className="text-base">{meta.emoji}</span>
                            <h3 className="text-sm font-semibold text-[#292524]">
                              {meta.label}
                            </h3>
                            <span className="text-xs text-[#8C837A]">
                              {meta.window}
                            </span>
                            {isNow && (
                              <span className="rounded-full bg-[#E6EFE9] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#2F5D44]">
                                Current window
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-medium text-[#78716C]">
                            {items.length} dut{items.length === 1 ? "y" : "ies"}
                          </span>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <AnimatePresence mode="popLayout">
                            {items.map((task) => {
                              const owner = task.assignedToMemberId
                                ? memberNameMap.get(task.assignedToMemberId) ??
                                  null
                                : null;
                              const otherPartner =
                                appMembers.find((m) => m.id !== owner?.id) ??
                                partnerMember;
                              return (
                                <TaskCard
                                  key={task.id}
                                  task={task}
                                  assignee={owner}
                                  showAssigneeBadge={todayScope === "both"}
                                  partner={otherPartner}
                                  isBusy={busyTaskId === task.id}
                                  onComplete={(id) => handleCompleteTask(id)}
                                  onMercyPass={handleMercyPass}
                                  onHandToPartner={handleHandToPartner}
                                  onEdit={(t) =>
                                    setTaskEditorState({ mode: "edit", task: t })
                                  }
                                />
                              );
                            })}
                          </AnimatePresence>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Shared / Paused Routine Pool */}
            {poolRoutineTasks.length > 0 && (
              <div className="rounded-3xl border border-[#E8E0D4] bg-[#F7F3EC] px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => setShowPoolDrawer((v) => !v)}
                  className="flex w-full items-center justify-between text-left text-xs font-semibold text-[#57534E] cursor-pointer"
                >
                  <span>
                    Shared &amp; Paused Pool ({poolRoutineTasks.length} routine
                    item{poolRoutineTasks.length === 1 ? "" : "s"} waiting for an open pocket)
                  </span>
                  {showPoolDrawer ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>

                <AnimatePresence>
                  {showPoolDrawer && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {poolRoutineTasks.map((task) => {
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
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setTaskEditorState({ mode: "edit", task })
                                  }
                                  className="rounded-xl p-1.5 text-[#8C837A] hover:bg-[#F3EDE4] hover:text-[#292524] cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busyTaskId === task.id}
                                  onClick={() => handleMoveToToday(task)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-[#D8CEBF] bg-[#FAF7F2] px-2.5 py-1.5 text-[11px] font-semibold text-[#46574C] hover:border-[#557761] hover:bg-[#E6EFE9] cursor-pointer"
                                >
                                  <Plus className="h-3 w-3" />
                                  Take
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
        )}

        {/* ================= TAB 2: FAMILY & PARENTS ================= */}
        {activeTab === "family" && (
          <div className="space-y-6">
            <ParentsCareSection
              offlineMembers={offlineMembers}
              tasks={dashboard.tasks}
              activeMember={activeMember}
              onLogCare={handleLogCaregiverWork}
              onStepIn={handleStepInForParent}
              onRecordGratitude={(toId, msg) => handleSendGratitude(toId, msg)}
            />

            <HouseholdFlowSection
              activeMember={activeMember}
              members={dashboard.members}
              checkIns={dashboard.todayCheckIns}
              tasks={dashboard.tasks}
              gratitudePings={dashboard.gratitudePings}
              onSendGratitude={(toId, msg) => handleSendGratitude(toId, msg)}
              onEditTask={(t) => setTaskEditorState({ mode: "edit", task: t })}
            />
          </div>
        )}

        {/* ================= TAB 3: SUPPLIES & RESEARCH ================= */}
        {activeTab === "supplies" && (
          <section className="space-y-4">
            <div>
              <h1 className="text-lg font-semibold text-[#292524]">
                Supplies, Costco &amp; Baby Research
              </h1>
              <p className="text-xs text-[#78716C]">
                Catch shopping needs, baby gear research, and &ldquo;don&apos;t forget&rdquo; items here before they turn into last-minute scrambles.
              </p>
            </div>

            <UnifiedQuickAdd
              placeholder="Add Costco item, Aaryan gear to research, or reminder… (Enter)"
              defaultBucket="supplies_research"
              onDirectAdd={(opts) =>
                handleQuickAddDirect(opts, "supplies_research")
              }
              onSmartSplit={handleSmartSplit}
              onOpenDetails={() =>
                setTaskEditorState({
                  mode: "create",
                  task: null,
                  defaultBucket: "supplies_research",
                })
              }
            />

            {suppliesResearchTasks.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#DDD3C5] bg-white p-8 text-center text-xs text-[#78716C]">
                Nothing queued in Supplies &amp; Research right now — add Costco runs or baby milestone items above.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {suppliesResearchTasks.map((task) => {
                  const cat = CATEGORY_META[task.category];
                  return (
                    <div
                      key={task.id}
                      className="flex flex-col justify-between gap-3 rounded-3xl border border-[#E8E0D4] bg-white p-4 shadow-[0_3px_14px_rgba(41,37,36,0.03)]"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cat.badgeClass}`}
                            >
                              {cat.shortLabel}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F0E8] px-2 py-0.5 text-[11px] text-[#6B635B]">
                              <Clock className="h-3 w-3" />
                              {task.estimatedMinutes}m
                            </span>
                            {task.isInvisibleLabor && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#DDD2E9] bg-[#F3EEF8] px-2 py-0.5 text-[11px] font-medium text-[#60497A]">
                                <Eye className="h-3 w-3" />
                                Research / Planning
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setTaskEditorState({ mode: "edit", task })
                            }
                            className="rounded-xl p-1.5 text-[#8C837A] hover:bg-[#F5F0E8] hover:text-[#292524] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <h3 className="text-sm font-semibold text-[#292524]">
                          {task.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busyTaskId === task.id}
                          onClick={() => handleCompleteTask(task.id)}
                          className="inline-flex items-center gap-1.5 rounded-2xl bg-[#557761] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#466451] cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Done
                        </button>
                        <button
                          type="button"
                          disabled={busyTaskId === task.id}
                          onClick={() => handleMoveToToday(task)}
                          className="inline-flex items-center gap-1 rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#EFE8DC] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Move to my Today
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ================= TAB 4: COMPLETED HISTORY + UNDO ================= */}
        {activeTab === "completed" && (
          <section className="space-y-4">
            <div>
              <h1 className="text-lg font-semibold text-[#292524]">
                Completed Across the Home
              </h1>
              <p className="text-xs text-[#78716C]">
                Every check-off and logged parent care moment is honored here. Tap Reopen anytime if you checked something by mistake.
              </p>
            </div>

            {completedTasks.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#DDD3C5] bg-white p-8 text-center text-xs text-[#78716C]">
                No completed items logged yet.
              </div>
            ) : (
              <div className="space-y-2">
                {completedTasks.map((task) => {
                  const who = task.assignedToMemberId
                    ? memberNameMap.get(task.assignedToMemberId)
                    : null;
                  const cat = CATEGORY_META[task.category];
                  const when = task.completedAt
                    ? new Date(task.completedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })
                    : "";

                  return (
                    <div
                      key={task.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E0D4] bg-white px-4 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                          style={{
                            backgroundColor: who?.avatarColor ?? "#557761",
                          }}
                        >
                          {(who?.name ?? "F").slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#292524]">
                            {task.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#78716C]">
                            <span className="font-semibold text-[#57534E]">
                              {who?.name ?? "Family"}
                            </span>
                            <span>•</span>
                            <span
                              className={`rounded-full border px-2 py-0.2 text-[10px] ${cat.badgeClass}`}
                            >
                              {cat.shortLabel}
                            </span>
                            {when && (
                              <>
                                <span>•</span>
                                <span>{when}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busyTaskId === task.id}
                        onClick={() => handleReopenTask(task.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#EFE8DC] cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reopen
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Floating Gentle Toast with Instant Undo */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-5 right-5 z-40 flex max-w-sm items-center gap-3 rounded-2xl border border-[#CBE0D2] bg-[#292524] px-4 py-3 text-xs font-medium text-[#FAF7F2] shadow-xl"
          >
            <span>{toast.message}</span>
            {toast.undoTaskId && (
              <button
                type="button"
                onClick={() => {
                  const id = toast.undoTaskId!;
                  setToast(null);
                  handleReopenTask(id);
                }}
                className="shrink-0 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25 cursor-pointer"
              >
                Undo
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals */}
      {showSprintModal && (
        <CoOpSprintModal
          members={appMembers.length > 0 ? appMembers : dashboard.members}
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
          defaultBucket={taskEditorState.defaultBucket}
          members={dashboard.members}
          activeMemberId={activeMember.id}
          onSave={(payload) =>
            taskEditorState.mode === "create"
              ? handleCreateFullTask(payload)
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
