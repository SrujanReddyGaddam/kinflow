import OpenAI from "openai";
import {
  CATEGORY_META,
  DailyCheckInDTO,
  getTodayDateString,
  GratitudeNudge,
  HarmonyPulse,
  MemberDTO,
  MoodState,
  TaskCategory,
  TaskDTO,
  TaskPriority,
  TaskStatus,
  TimeOfDaySlot,
} from "./types";

export interface EffectiveMemberState {
  member: MemberDTO;
  energyLevel: number; // 1-100
  mood: MoodState;
  availableMinutes: number;
  effectiveAvailableMinutes: number; // adjusted gently after mercy passes
  mercyPassesToday: number;
  isLowBattery: boolean; // energy < 35 or overwhelmed
  rolling14DayWeightedPoints: number;
}

export interface BalancedTaskAssignment {
  taskId: string;
  status: TaskStatus;
  assignedToMemberId: string | null;
  aiRationale: string | null;
  bonusAppreciation?: boolean;
}

export interface RebalanceResult {
  assignments: BalancedTaskAssignment[];
  allExhaustedMode: boolean;
  harmonyPulse: HarmonyPulse;
}

const DEFAULT_CHECKIN = {
  energyLevel: 65,
  mood: "steady" as MoodState,
  availableMinutes: 45,
  mercyPassesToday: 0,
};

const FINANCIAL_OR_DEADLINE_REGEX =
  /\b(return|returns|refund|bill|bills|pay|payment|tax|taxes|invoice|credit card|bank|insurance|fee|renew|renewal|registration|warranty|deadline|expir|pediatrician|doctor|prescription|reimburse|mortgage|rent|utility|water bill|electric bill|irs|dmv)\b/i;

/**
 * Detects financial, return-window, medical, or strict-deadline tasks that should
 * naturally outrank routine chores like cleaning a bathroom.
 */
export function isFinancialOrTimeSensitive(title: string): boolean {
  return FINANCIAL_OR_DEADLINE_REGEX.test(title);
}

/**
 * Returns the live Time-of-Day slot matching the local wall clock.
 */
export function getCurrentTimeOfDaySlot(now: Date = new Date()): TimeOfDaySlot {
  const hour = now.getHours();
  if (hour < 11) return "morning";
  if (hour < 17) return "midday";
  return "evening";
}

/**
 * Returns whole calendar days until `dueDate` (YYYY-MM-DD). Negative = overdue, 0 = due today.
 */
export function getDaysUntilDueDate(
  dueDate: string | null | undefined,
  now: Date = new Date()
): number | null {
  if (!dueDate) return null;
  const todayStr = getTodayDateString(now);
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  const dueMs = Date.parse(`${dueDate}T00:00:00Z`);
  if (Number.isNaN(dueMs) || Number.isNaN(todayMs)) return null;
  return Math.round((dueMs - todayMs) / (24 * 60 * 60 * 1000));
}

/**
 * Computes a unified importance score for task scheduling & ordering:
 * - Critical/High priority + financial/return keywords outrank routine chores (e.g. bathroom cleaning)
 * - Near deadlines (overdue, due today, due tomorrow) escalate automatically
 * - Daily duties maintain a reliable baseline so they are always staffed in their Time-of-Day window
 */
export function computeTaskImportanceScore(
  task: Pick<
    TaskDTO,
    "title" | "priority" | "urgency" | "dueDate" | "recurrence" | "timeOfDay" | "estimatedMinutes" | "bonusAppreciation"
  >,
  now: Date = new Date()
): number {
  const priorityScores: Record<TaskPriority, number> = {
    critical: 110,
    high: 65,
    normal: 25,
    low: 0,
  };
  const urgencyScores: Record<string, number> = {
    now: 35,
    today: 15,
    flexible: 0,
  };

  let score =
    (priorityScores[task.priority] ?? 25) +
    (urgencyScores[task.urgency] ?? 15);

  if (isFinancialOrTimeSensitive(task.title)) {
    score += 45;
  }

  const daysUntil = getDaysUntilDueDate(task.dueDate, now);
  if (daysUntil !== null) {
    if (daysUntil < 0) score += 120;
    else if (daysUntil === 0) score += 95;
    else if (daysUntil === 1) score += 75;
    else if (daysUntil <= 3) score += 45;
    else if (daysUntil <= 7) score += 20;
  }

  if (task.recurrence === "daily") {
    score += 50;
    if (task.timeOfDay === getCurrentTimeOfDaySlot(now)) {
      score += 20;
    }
  }

  if (task.bonusAppreciation) {
    score += 18;
  }

  // Gentle quick-win tiebreaker (shorter tasks slightly favored inside equal importance)
  score += Math.max(0, 10 - Math.floor(task.estimatedMinutes / 10));

  return score;
}

/**
 * Determines whether a task counts as high-friction (physical/lengthy/draining).
 */
export function isHighFrictionTask(
  task: Pick<TaskDTO, "baseEffortPoints" | "estimatedMinutes" | "category">,
  member?: MemberDTO
): boolean {
  const affinity = member?.skillPreferences[task.category] ?? 3;
  return (
    task.baseEffortPoints >= 20 ||
    task.estimatedMinutes >= 20 ||
    affinity <= 2
  );
}

/**
 * Dynamic Effort Multiplier:
 * - If energy < 35% OR mood === "overwhelmed": high-friction tasks cost 1.8x
 *   perceived effort so the balancer protects them from burnout.
 * - Even lighter tasks get a gentle 1.25x cost when overwhelmed.
 * - Tired members get a 1.3x multiplier on high-friction tasks.
 */
export function calculateDynamicEffortMultiplier(
  energyLevel: number,
  mood: MoodState,
  highFriction: boolean
): number {
  const isProtected = energyLevel < 35 || mood === "overwhelmed";
  if (isProtected) {
    return highFriction ? 1.8 : 1.25;
  }
  if (mood === "tired" || energyLevel < 50) {
    return highFriction ? 1.3 : 1.1;
  }
  if (mood === "energized" && energyLevel >= 75) {
    return 0.9;
  }
  return 1.0;
}

/**
 * Calculates actual weighted effort points credited invisibly upon task completion.
 * Rewards stepping up during low-energy moments and values invisible mental labor (+15%).
 */
export function calculateWeightedCompletionPoints(
  task: Pick<
    TaskDTO,
    "baseEffortPoints" | "estimatedMinutes" | "category" | "isInvisibleLabor"
  >,
  checkIn?: Pick<DailyCheckInDTO, "energyLevel" | "mood"> | null,
  member?: MemberDTO
): number {
  const energy = checkIn?.energyLevel ?? DEFAULT_CHECKIN.energyLevel;
  const mood = checkIn?.mood ?? DEFAULT_CHECKIN.mood;
  const highFriction = isHighFrictionTask(task, member);
  const multiplier = calculateDynamicEffortMultiplier(
    energy,
    mood,
    highFriction
  );
  const invisibleBonus = task.isInvisibleLabor ? 1.15 : 1.0;
  return Math.round(task.baseEffortPoints * multiplier * invisibleBonus * 10) / 10;
}

/**
 * Computes rolling N-day invisible weighted effort totals per member.
 */
export function computeRollingWeightedEffort(
  members: MemberDTO[],
  tasks: TaskDTO[],
  windowDays = 14,
  now: Date = new Date()
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const m of members) {
    totals[m.id] = 0;
  }

  const cutoffMs = now.getTime() - windowDays * 24 * 60 * 60 * 1000;

  for (const task of tasks) {
    if (
      task.status !== "completed" ||
      !task.assignedToMemberId ||
      !task.completedAt
    ) {
      continue;
    }
    const completedMs = new Date(task.completedAt).getTime();
    if (completedMs < cutoffMs) continue;

    const pts = task.actualWeightedPoints ?? task.baseEffortPoints;
    if (totals[task.assignedToMemberId] !== undefined) {
      totals[task.assignedToMemberId] += pts;
    }
  }

  return totals;
}

/**
 * Builds normalized member state for today's balancing pass.
 */
export function buildEffectiveMemberStates(
  members: MemberDTO[],
  checkInsByMember: Record<string, DailyCheckInDTO | undefined>,
  tasks: TaskDTO[],
  fairnessWindowDays = 14,
  now: Date = new Date()
): EffectiveMemberState[] {
  const rolling = computeRollingWeightedEffort(
    members,
    tasks,
    fairnessWindowDays,
    now
  );

  return members.map((member) => {
    const checkIn = checkInsByMember[member.id];
    const rawEnergy = checkIn?.energyLevel ?? DEFAULT_CHECKIN.energyLevel;
    const mood = checkIn?.mood ?? DEFAULT_CHECKIN.mood;
    const availableMinutes =
      checkIn?.availableMinutes ?? DEFAULT_CHECKIN.availableMinutes;
    const mercyPassesToday = checkIn?.mercyPassesToday ?? 0;

    // Each zero-guilt mercy pass silently softens today's capacity by 15%
    const capacityFactor = Math.max(0.4, 1 - mercyPassesToday * 0.15);
    const effectiveEnergy = Math.max(
      10,
      Math.round(rawEnergy - mercyPassesToday * 8)
    );
    const effectiveAvailableMinutes = Math.round(
      availableMinutes * capacityFactor
    );

    const isLowBattery = effectiveEnergy < 35 || mood === "overwhelmed";

    return {
      member,
      energyLevel: effectiveEnergy,
      mood,
      availableMinutes,
      effectiveAvailableMinutes,
      mercyPassesToday,
      isLowBattery,
      rolling14DayWeightedPoints: rolling[member.id] ?? 0,
    };
  });
}

/**
 * Checks if the entire household is exhausted / in burnout protection.
 */
export function isWholeHouseholdExhausted(
  states: EffectiveMemberState[]
): boolean {
  if (states.length === 0) return true;
  return states.every(
    (s) => s.isLowBattery || s.effectiveAvailableMinutes < 15
  );
}

/**
 * Generates a warm, 1-line empathetic rationale explaining why a task matched a member.
 */
export function buildDeterministicRationale(params: {
  task: TaskDTO;
  chosen: EffectiveMemberState;
  allStates: EffectiveMemberState[];
  allExhaustedMode: boolean;
  avgRollingPoints: number;
}): string {
  const { task, chosen, allStates, allExhaustedMode, avgRollingPoints } = params;
  const others = allStates.filter((s) => s.member.id !== chosen.member.id);
  const lowEnergyOther = others.find((s) => s.isLowBattery);
  const affinity = chosen.member.skillPreferences[task.category] ?? 3;
  const catName = CATEGORY_META[task.category].shortLabel.toLowerCase();

  if (task.bonusAppreciation) {
    const passer = allStates.find((s) =>
      task.passedByMemberIds.includes(s.member.id)
    );
    if (passer) {
      return `Bonus appreciation: ${passer.member.name} took a gentle pass — fits your ${chosen.availableMinutes}-min window nicely.`;
    }
    return `Bonus appreciation: picked up gently from the pool to fit your ${chosen.availableMinutes}-min pocket.`;
  }

  if (allExhaustedMode) {
    return `Essential for now: flexible chores are paused so everyone can recharge tonight.`;
  }

  const daysUntil = getDaysUntilDueDate(task.dueDate);
  if (daysUntil !== null && daysUntil <= 1) {
    const dueLabel =
      daysUntil < 0 ? "overdue" : daysUntil === 0 ? "due today" : "due tomorrow";
    return `Priority deadline (${dueLabel}) — scheduled ahead of routine chores & fits your ${chosen.availableMinutes}-min window.`;
  }

  if (task.priority === "critical" || isFinancialOrTimeSensitive(task.title)) {
    return `Financial / high-priority item — ranked ahead of routine chores & matched to your ${chosen.availableMinutes}-min pocket.`;
  }

  if (task.recurrence === "daily" && task.timeOfDay !== "anytime") {
    return `Daily ${task.timeOfDay} duty — matched to your rhythm so the household stays on track.`;
  }

  if (lowEnergyOther && chosen.energyLevel >= 50) {
    return `Matched to you: fits your ${chosen.availableMinutes}-min window & ${lowEnergyOther.member.name} is running low on energy today.`;
  }

  if (chosen.isLowBattery && !isHighFrictionTask(task, chosen.member)) {
    return `Gentle pick for a low-battery day: quick ${task.estimatedMinutes}-min lift while heavier items shift elsewhere.`;
  }

  if (affinity >= 4) {
    return `Matched to your flow: you enjoy ${catName} and this fits comfortably in your ${chosen.availableMinutes}-min pocket.`;
  }

  if (
    avgRollingPoints > 0 &&
    chosen.rolling14DayWeightedPoints < avgRollingPoints * 0.88
  ) {
    return `Smooths the household rhythm: fits your ${chosen.availableMinutes}-min window while others catch a breather.`;
  }

  if (task.isInvisibleLabor) {
    return `Invisible load spotted: a quick ${task.estimatedMinutes}-min mental-load check that fits your current focus.`;
  }

  return `Right-sized for today: fits your ${chosen.availableMinutes}-min window with a steady pace.`;
}

/**
 * Core deterministic multi-factor load-balancing engine.
 * Factors:
 * 1. Dynamic Effort Multiplier (1.8x burnout protection when energy < 35% or overwhelmed)
 * 2. Time Fit (estimatedMinutes <= remaining available minutes)
 * 3. Skill & Preference Affinity (1-5 preference map)
 * 4. Rolling 14-Day Equity (invisible weighted effort balance)
 * 5. Zero-Guilt Mercy exclusions (never re-assigns a task back to someone who passed it)
 * 6. Focus cap (keeps "My Focus Today" calm and low-anxiety, 2-4 right-sized tasks per person)
 */
export function rebalanceHouseholdTasks(params: {
  members: MemberDTO[];
  checkInsByMember: Record<string, DailyCheckInDTO | undefined>;
  tasks: TaskDTO[];
  fairnessWindowDays?: number;
  now?: Date;
  maxFocusPerMember?: number;
}): RebalanceResult {
  const {
    members,
    checkInsByMember,
    tasks,
    fairnessWindowDays = 14,
    now = new Date(),
    maxFocusPerMember = 5,
  } = params;

  // Protect offline caregivers (e.g. grandparents who don't use the app)
  // from ever being auto-assigned unasked tasks!
  const activeAppMembers = members.filter((m) => m.usesApp !== false);
  const poolMembers = activeAppMembers.length > 0 ? activeAppMembers : members;

  const states = buildEffectiveMemberStates(
    poolMembers,
    checkInsByMember,
    tasks,
    fairnessWindowDays,
    now
  );

  const allExhaustedMode = isWholeHouseholdExhausted(states);
  const avgRolling =
    states.length > 0
      ? states.reduce((acc, s) => acc + s.rolling14DayWeightedPoints, 0) /
        states.length
      : 0;

  // Track remaining minutes and assigned count for this rebalancing pass
  const remainingMinutes: Record<string, number> = {};
  const assignedCount: Record<string, number> = {};
  const assignedWeightedLoadToday: Record<string, number> = {};

  for (const s of states) {
    remainingMinutes[s.member.id] = s.effectiveAvailableMinutes;
    assignedCount[s.member.id] = 0;
    assignedWeightedLoadToday[s.member.id] = 0;
  }

  // Reserve capacity for tasks already actively `in_progress`
  for (const task of tasks) {
    if (task.status === "in_progress" && task.assignedToMemberId) {
      if (remainingMinutes[task.assignedToMemberId] !== undefined) {
        remainingMinutes[task.assignedToMemberId] = Math.max(
          0,
          remainingMinutes[task.assignedToMemberId] - task.estimatedMinutes
        );
        assignedCount[task.assignedToMemberId] += 1;
      }
    }
  }

  // Filter tasks eligible for balancing:
  // - skip completed, actively in_progress, and supplies_research items
  // - skip tasks already manually held by an offline caregiver (usesApp === false)
  const offlineMemberIds = new Set(
    members.filter((m) => m.usesApp === false).map((m) => m.id)
  );
  const activePool = tasks.filter(
    (t) =>
      t.bucket !== "supplies_research" &&
      !(t.assignedToMemberId && offlineMemberIds.has(t.assignedToMemberId)) &&
      (t.status === "unassigned" ||
        t.status === "suggested" ||
        t.status === "deferred")
  );

  // Sort by unified importance score:
  // Critical/financial/returns & near deadlines + daily duties outrank routine low-priority chores
  const sortedPool = [...activePool].sort((a, b) => {
    const scoreDiff =
      computeTaskImportanceScore(b, now) - computeTaskImportanceScore(a, now);
    if (scoreDiff !== 0) return scoreDiff;
    return a.estimatedMinutes - b.estimatedMinutes;
  });

  const assignments: BalancedTaskAssignment[] = [];

  for (const task of sortedPool) {
    const daysUntil = getDaysUntilDueDate(task.dueDate, now);
    const isCriticalOrDueNow =
      task.urgency === "now" ||
      task.priority === "critical" ||
      (daysUntil !== null && daysUntil <= 0);

    // Edge case: When ALL members are exhausted, defer ALL flexible/non-critical tasks immediately
    // and surface only essential `now` / critical / due-today tasks.
    if (allExhaustedMode && !isCriticalOrDueNow) {
      assignments.push({
        taskId: task.id,
        status: "deferred",
        assignedToMemberId: null,
        aiRationale:
          task.urgency === "flexible"
            ? "Deferred automatically — everyone's battery is running low today. Rest comes first."
            : "Paused gently for today so the household can focus only on immediate essentials.",
      });
      continue;
    }

    // Evaluate each eligible member
    const candidates = states
      .filter((state) => {
        // Respect zero-guilt mercy pass: never bounce back to someone who passed it
        if (task.passedByMemberIds.includes(state.member.id)) {
          return false;
        }

        // Focus cap: keep daily focus calm (lower cap of 2 when low battery)
        const personalCap = state.isLowBattery
          ? Math.min(2, maxFocusPerMember)
          : maxFocusPerMember;
        if (assignedCount[state.member.id] >= personalCap) {
          return false;
        }

        // Strict time fit: estimatedMinutes <= member's remaining available minutes
        const remMins = remainingMinutes[state.member.id];
        if (task.estimatedMinutes > remMins) {
          // Only allow an essential `now` task in allExhaustedMode if everyone has 0 mins
          if (
            !(
              allExhaustedMode &&
              task.urgency === "now" &&
              states.every((s) => remainingMinutes[s.member.id] < task.estimatedMinutes)
            )
          ) {
            return false;
          }
        }

        // Protect low-battery members from high-friction flexible/today tasks if someone else can help
        const highFriction = isHighFrictionTask(task, state.member);
        if (
          state.isLowBattery &&
          highFriction &&
          task.urgency === "flexible"
        ) {
          return false;
        }

        return true;
      })
      .map((state) => {
        const highFriction = isHighFrictionTask(task, state.member);
        const effortMultiplier = calculateDynamicEffortMultiplier(
          state.energyLevel,
          state.mood,
          highFriction
        );
        const perceivedEffort = task.baseEffortPoints * effortMultiplier;

        // 1. Perceived effort cost (lower perceived effort -> higher score)
        // High-friction task for a <35% energy member gets penalized heavily via 1.8x multiplier
        const effortPenalty = perceivedEffort * 1.4;

        // 2. Skill & preference affinity (1..5 -> -24 to +24)
        const affinity = state.member.skillPreferences[task.category] ?? 3;
        const affinityBonus = (affinity - 3) * 12;

        // 3. Rolling 14-day equity (gentle pull toward household equilibrium)
        const projectedRolling =
          state.rolling14DayWeightedPoints +
          assignedWeightedLoadToday[state.member.id];
        const equityDelta = avgRolling - projectedRolling; // positive if member carried less lately
        const equityBonus = Math.max(-25, Math.min(25, equityDelta * 0.25));

        // 4. Energy & time cushion bonus
        const energyBonus = (state.energyLevel - 50) * 0.45;
        const slackMinutes =
          remainingMinutes[state.member.id] - task.estimatedMinutes;
        const timeFitBonus = Math.min(12, Math.max(-10, slackMinutes * 0.2));

        // 5. Spread tasks smoothly today so one person doesn't get stacked with 4 before partner gets 1
        const spreadPenalty = assignedCount[state.member.id] * 11;

        const score =
          100 -
          effortPenalty +
          affinityBonus +
          equityBonus +
          energyBonus +
          timeFitBonus -
          spreadPenalty;

        return { state, score, perceivedEffort };
      })
      .sort((a, b) => b.score - a.score);

    if (candidates.length === 0) {
      // No member fits right now without overload -> defer flexible, leave today/now gently unassigned/deferred
      assignments.push({
        taskId: task.id,
        status: task.urgency === "flexible" ? "deferred" : "unassigned",
        assignedToMemberId: null,
        aiRationale:
          task.urgency === "flexible"
            ? "Tucked away gently for a higher-energy day — no rush on this one."
            : "Waiting in the shared pool until someone opens up a matching time pocket.",
      });
      continue;
    }

    const best = candidates[0];
    remainingMinutes[best.state.member.id] = Math.max(
      0,
      remainingMinutes[best.state.member.id] - task.estimatedMinutes
    );
    assignedCount[best.state.member.id] += 1;
    assignedWeightedLoadToday[best.state.member.id] += best.perceivedEffort;

    assignments.push({
      taskId: task.id,
      status: "suggested",
      assignedToMemberId: best.state.member.id,
      aiRationale: buildDeterministicRationale({
        task,
        chosen: best.state,
        allStates: states,
        allExhaustedMode,
        avgRollingPoints: avgRolling,
      }),
      bonusAppreciation: task.bonusAppreciation,
    });
  }

  // Merge updated assignments into a virtual snapshot for harmony pulse calculation
  const assignmentMap = new Map(assignments.map((a) => [a.taskId, a]));
  const updatedTasks = tasks.map((t) => {
    const upd = assignmentMap.get(t.id);
    if (!upd) return t;
    return {
      ...t,
      status: upd.status,
      assignedToMemberId: upd.assignedToMemberId,
      aiRationale: upd.aiRationale,
    };
  });

  const harmonyPulse = computeHarmonyPulse(states, updatedTasks, allExhaustedMode);

  return {
    assignments,
    allExhaustedMode,
    harmonyPulse,
  };
}

/**
 * Computes the Household Harmony Pulse — a warm collective rhythm metric
 * (never a competitive point gap or leaderboard).
 */
export function computeHarmonyPulse(
  states: EffectiveMemberState[],
  tasks: TaskDTO[],
  allExhaustedMode: boolean
): HarmonyPulse {
  const avgEnergy =
    states.length > 0
      ? Math.round(
          states.reduce((acc, s) => acc + s.energyLevel, 0) / states.length
        )
      : 65;

  const deferredCount = tasks.filter((t) => t.status === "deferred").length;

  // Measure rolling equity smoothness softly (0..1, 1 = perfectly balanced)
  const rollingValues = states.map((s) => s.rolling14DayWeightedPoints);
  const totalRolling = rollingValues.reduce((a, b) => a + b, 0);
  let equitySmoothness = 0.85;
  if (totalRolling > 0 && states.length > 1) {
    const idealShare = 1 / states.length;
    const maxDeviation = Math.max(
      ...rollingValues.map((v) => Math.abs(v / totalRolling - idealShare))
    );
    equitySmoothness = Math.max(0.4, 1 - maxDeviation * 1.4);
  }

  const energyComponent = Math.min(1, avgEnergy / 80);
  const harmonyScore = Math.round(
    Math.min(98, Math.max(48, equitySmoothness * 60 + energyComponent * 40))
  );

  if (allExhaustedMode) {
    return {
      harmonyScore: Math.max(62, harmonyScore),
      status: "rest_mode",
      headline: "Rest & Essentials Mode",
      subtext: `Everyone's battery is running low — ${deferredCount} flexible task${deferredCount === 1 ? "" : "s"} paused so you can recharge.`,
      activeEnergyAverage: avgEnergy,
      deferredCount,
      allExhaustedMode: true,
    };
  }

  const someoneProtected = states.some((s) => s.isLowBattery);
  if (someoneProtected) {
    const restingNames = states
      .filter((s) => s.isLowBattery)
      .map((s) => s.member.name)
      .join(" & ");
    return {
      harmonyScore,
      status: "gentle_rebalance",
      headline: "Gentle Rebalance Active",
      subtext: `Protecting ${restingNames}'s bandwidth today by shifting heavier chores to open pockets.`,
      activeEnergyAverage: avgEnergy,
      deferredCount,
      allExhaustedMode: false,
    };
  }

  return {
    harmonyScore,
    status: "in_flow",
    headline: "Household in Calm Flow",
    subtext:
      "Tasks are matched to everyone's energy, preferences, and 14-day rhythm.",
    activeEnergyAverage: avgEnergy,
    deferredCount,
    allExhaustedMode: false,
  };
}

/**
 * Private Micro-Gratitude Nudges:
 * When one member carries >65% of the household's weighted effort over the past 3 days,
 * privately surface a gentle appreciation prompt ONLY to the other household members.
 */
export function computeGratitudeNudges(
  members: MemberDTO[],
  tasks: TaskDTO[],
  now: Date = new Date()
): Record<string, GratitudeNudge | null> {
  const result: Record<string, GratitudeNudge | null> = {};
  for (const m of members) {
    result[m.id] = null;
  }
  if (members.length < 2) return result;

  const threeDaysAgoMs = now.getTime() - 3 * 24 * 60 * 60 * 1000;
  const memberPoints: Record<string, number> = {};
  const memberCategoryPoints: Record<string, Partial<Record<TaskCategory, number>>> =
    {};

  for (const m of members) {
    memberPoints[m.id] = 0;
    memberCategoryPoints[m.id] = {};
  }

  let total3DayPoints = 0;

  for (const task of tasks) {
    if (
      task.status !== "completed" ||
      !task.assignedToMemberId ||
      !task.completedAt
    ) {
      continue;
    }
    const completedMs = new Date(task.completedAt).getTime();
    if (completedMs < threeDaysAgoMs) continue;
    if (memberPoints[task.assignedToMemberId] === undefined) continue;

    const pts = task.actualWeightedPoints ?? task.baseEffortPoints;
    memberPoints[task.assignedToMemberId] += pts;
    memberCategoryPoints[task.assignedToMemberId][task.category] =
      (memberCategoryPoints[task.assignedToMemberId][task.category] ?? 0) + pts;
    total3DayPoints += pts;
  }

  // Avoid noisy nudges if virtually nothing was logged in 3 days
  if (total3DayPoints < 25) return result;

  // Trigger gratitude nudge if:
  // 1) An offline caregiver (like Mom/Dad) carried >35% of the household's weighted effort over 3 days
  //    so the app users remember to thank them in person & step in so they're never taken for granted, OR
  // 2) Any member carried >65% of weighted effort over 3 days.
  const offlineHeavyCarrier = members
    .filter((m) => m.usesApp === false)
    .sort((a, b) => memberPoints[b.id] - memberPoints[a.id])
    .find((m) => memberPoints[m.id] / total3DayPoints > 0.35);

  const generalHeavyCarrier = members.find(
    (m) => memberPoints[m.id] / total3DayPoints > 0.65
  );

  const heavyCarrier = generalHeavyCarrier ?? offlineHeavyCarrier;

  if (!heavyCarrier) return result;

  const sharePercent = Math.round(
    (memberPoints[heavyCarrier.id] / total3DayPoints) * 100
  );

  const topCategories = (
    Object.entries(memberCategoryPoints[heavyCarrier.id]) as Array<
      [TaskCategory, number]
    >
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([cat]) => cat);

  const catLabels = topCategories.map((cat) =>
    CATEGORY_META[cat].shortLabel.toLowerCase()
  );
  const categoryPhrase =
    catLabels.length === 2
      ? `${catLabels[0]} and ${catLabels[1]}`
      : catLabels[0] ?? "household care";

  const isOfflineHelper = heavyCarrier.usesApp === false;

  const nudge: GratitudeNudge = {
    targetMemberId: heavyCarrier.id,
    targetMemberName: heavyCarrier.name,
    targetUsesApp: !isOfflineHelper,
    topCategories,
    sharePercent,
    prompt: isOfflineHelper
      ? `${heavyCarrier.name} has carried extra weight with ${categoryPhrase} lately. Remember to thank them in person or step in tonight?`
      : `${heavyCarrier.name} carried extra weight with ${categoryPhrase} lately. Send a quick thank-you?`,
    presets: isOfflineHelper
      ? [
          `Thanked ${heavyCarrier.name} in person for all the ${categoryPhrase} lately 💛`,
          `Made evening chai & told ${heavyCarrier.name} we appreciate everything they do ☕`,
          `Stepping in tonight so ${heavyCarrier.name} can rest and put their feet up 🌿`,
        ]
      : [
          `Thank you for carrying so much of the ${categoryPhrase} lately — I really see it 💛`,
          `Appreciate you holding down ${categoryPhrase} these past few days. Let me take the next shift 🌿`,
          `Huge thank-you for all the extra care you've poured into home lately ✨`,
        ],
  };

  // Privately surface ONLY to other members — never to the heavy carrier themselves
  for (const m of members) {
    if (m.id !== heavyCarrier.id) {
      result[m.id] = nudge;
    }
  }

  return result;
}

/**
 * Optional OpenAI rationale polisher.
 * Falls back cleanly to deterministic rationales if OPENAI_API_KEY is missing or fails.
 */
export async function maybePolishRationalesWithAI(params: {
  assignments: BalancedTaskAssignment[];
  tasks: TaskDTO[];
  members: MemberDTO[];
  checkInsByMember: Record<string, DailyCheckInDTO | undefined>;
}): Promise<{ assignments: BalancedTaskAssignment[]; usedAI: boolean }> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return { assignments: params.assignments, usedAI: false };
  }

  const suggested = params.assignments.filter(
    (a) => a.status === "suggested" && a.assignedToMemberId
  );
  if (suggested.length === 0) {
    return { assignments: params.assignments, usedAI: false };
  }

  try {
    const client = new OpenAI({ apiKey });
    const memberMap = new Map(params.members.map((m) => [m.id, m]));
    const taskMap = new Map(params.tasks.map((t) => [t.id, t]));

    const payload = suggested.slice(0, 8).map((a) => {
      const task = taskMap.get(a.taskId);
      const assignee = a.assignedToMemberId
        ? memberMap.get(a.assignedToMemberId)
        : undefined;
      const checkIn = a.assignedToMemberId
        ? params.checkInsByMember[a.assignedToMemberId]
        : undefined;
      return {
        taskId: a.taskId,
        taskTitle: task?.title,
        minutes: task?.estimatedMinutes,
        invisibleLabor: task?.isInvisibleLabor,
        bonusAppreciation: a.bonusAppreciation ?? false,
        assigneeName: assignee?.name,
        assigneeEnergy: checkIn?.energyLevel ?? 65,
        assigneeMood: checkIn?.mood ?? "steady",
        assigneeAvailableMinutes: checkIn?.availableMinutes ?? 45,
        fallbackRationale: a.aiRationale,
      };
    });

    const householdMoodSummary = params.members.map((m) => {
      const ci = params.checkInsByMember[m.id];
      return `${m.name}: energy ${ci?.energyLevel ?? 65}%, mood ${ci?.mood ?? "steady"}, ${ci?.availableMinutes ?? 45}m free`;
    });

    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are KinFlow, an empathetic household air-traffic controller. For each assigned task, write a warm, concise 1-line rationale (max 16 words) explaining why this person was gently matched. Never mention raw points, scores, or blame. Return JSON: { \"rationales\": { \"<taskId>\": \"<1-line rationale>\" } }",
        },
        {
          role: "user",
          content: JSON.stringify({
            householdMoodSummary,
            assignments: payload,
          }),
        },
      ],
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) return { assignments: params.assignments, usedAI: false };

    const parsed = JSON.parse(content) as {
      rationales?: Record<string, string>;
    };
    if (!parsed.rationales) {
      return { assignments: params.assignments, usedAI: false };
    }

    const updated = params.assignments.map((a) => {
      const custom = parsed.rationales?.[a.taskId];
      return custom && custom.trim().length > 0
        ? { ...a, aiRationale: custom.trim() }
        : a;
    });

    return { assignments: updated, usedAI: true };
  } catch {
    return { assignments: params.assignments, usedAI: false };
  }
}
