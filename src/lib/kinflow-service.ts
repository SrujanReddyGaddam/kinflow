import {
  buildEffectiveMemberStates,
  calculateWeightedCompletionPoints,
  computeGratitudeNudges,
  computeHarmonyPulse,
  isWholeHouseholdExhausted,
  maybePolishRationalesWithAI,
  rebalanceHouseholdTasks,
} from "./ai-balancer";
import { parseQuickAddText } from "./nlp-parser";
import { getRepository } from "./storage";
import { getTemplateById } from "./templates";
import {
  AVATAR_PALETTE,
  DailyCheckInDTO,
  DashboardPayload,
  getTodayDateString,
  MoodState,
  SkillPreferences,
  TaskCategory,
  TaskStatus,
  TaskUrgency,
} from "./types";

async function resolveHousehold(householdId?: string | null) {
  const repo = getRepository();
  if (householdId) {
    const found = await repo.getHouseholdById(householdId);
    if (found) return found;
  }
  return repo.getPrimaryHousehold();
}

export async function getDashboardPayload(
  householdId?: string | null
): Promise<DashboardPayload | null> {
  const repo = getRepository();
  const household = await resolveHousehold(householdId);
  if (!household) return null;

  const today = getTodayDateString();
  const [members, checkIns, tasks, gratitudePings] = await Promise.all([
    repo.getMembers(household.id),
    repo.getCheckInsForDate(household.id, today),
    repo.getTasks(household.id),
    repo.getRecentGratitude(household.id, 15),
  ]);

  const todayCheckIns: Record<string, DailyCheckInDTO> = {};
  for (const ci of checkIns) {
    todayCheckIns[ci.memberId] = ci;
  }

  const now = new Date();
  const states = buildEffectiveMemberStates(
    members,
    todayCheckIns,
    tasks,
    household.fairnessWindowDays,
    now
  );
  const allExhausted = isWholeHouseholdExhausted(states);
  const harmonyPulse = computeHarmonyPulse(states, tasks, allExhausted);
  const gratitudeNudges = computeGratitudeNudges(members, tasks, now);

  return {
    household,
    members,
    todayCheckIns,
    tasks,
    gratitudePings,
    harmonyPulse,
    gratitudeNudges,
    aiMode: process.env.OPENAI_API_KEY?.trim() ? "openai" : "deterministic",
  };
}

export async function rebalanceHousehold(
  householdId?: string | null
): Promise<DashboardPayload | null> {
  const repo = getRepository();
  const household = await resolveHousehold(householdId);
  if (!household) return null;

  const today = getTodayDateString();
  const [members, checkIns, tasks] = await Promise.all([
    repo.getMembers(household.id),
    repo.getCheckInsForDate(household.id, today),
    repo.getTasks(household.id),
  ]);

  const checkInsByMember: Record<string, DailyCheckInDTO | undefined> = {};
  for (const ci of checkIns) {
    checkInsByMember[ci.memberId] = ci;
  }

  const balanced = rebalanceHouseholdTasks({
    members,
    checkInsByMember,
    tasks,
    fairnessWindowDays: household.fairnessWindowDays,
    now: new Date(),
  });

  const polished = await maybePolishRationalesWithAI({
    assignments: balanced.assignments,
    tasks,
    members,
    checkInsByMember,
  });

  await repo.bulkUpdateTaskAssignments(polished.assignments);
  return getDashboardPayload(household.id);
}

export async function submitDailyCheckIn(params: {
  householdId?: string | null;
  memberId: string;
  energyLevel: number;
  mood: MoodState;
  availableMinutes: number;
  notes?: string;
}): Promise<DashboardPayload | null> {
  const repo = getRepository();
  const today = getTodayDateString();

  await repo.upsertCheckIn({
    memberId: params.memberId,
    date: today,
    energyLevel: params.energyLevel,
    mood: params.mood,
    availableMinutes: params.availableMinutes,
    notes: params.notes ?? "",
  });

  return rebalanceHousehold(params.householdId);
}

export async function completeTaskAction(params: {
  taskId: string;
  memberId?: string;
}): Promise<DashboardPayload | null> {
  const repo = getRepository();
  const task = await repo.getTaskById(params.taskId);
  if (!task) return null;

  const completedBy = params.memberId || task.assignedToMemberId;
  const members = await repo.getMembers(task.householdId);
  const member = members.find((m) => m.id === completedBy);
  const today = getTodayDateString();
  const checkIns = await repo.getCheckInsForDate(task.householdId, today);
  const memberCheckIn = checkIns.find((c) => c.memberId === completedBy);

  const actualWeightedPoints = calculateWeightedCompletionPoints(
    task,
    memberCheckIn,
    member
  );

  await repo.updateTask(task.id, {
    status: "completed",
    assignedToMemberId: completedBy ?? null,
    completedAt: new Date(),
    actualWeightedPoints,
  });

  // Gently fill open capacity if appropriate
  return rebalanceHousehold(task.householdId);
}

export async function mercyPassTaskAction(params: {
  taskId: string;
  memberId: string;
}): Promise<DashboardPayload | null> {
  const repo = getRepository();
  const task = await repo.getTaskById(params.taskId);
  if (!task) return null;

  const today = getTodayDateString();
  const checkIns = await repo.getCheckInsForDate(task.householdId, today);
  const currentCheckIn = checkIns.find((c) => c.memberId === params.memberId);

  // Silently lower today's capacity without any blame or penalty
  await repo.upsertCheckIn({
    memberId: params.memberId,
    date: today,
    energyLevel: currentCheckIn?.energyLevel ?? 60,
    mood: currentCheckIn?.mood ?? "steady",
    availableMinutes: currentCheckIn?.availableMinutes ?? 45,
    notes: currentCheckIn?.notes ?? "",
    incrementMercyPasses: true,
  });

  const passedSet = Array.from(
    new Set([...task.passedByMemberIds, params.memberId])
  );

  if (task.urgency === "flexible") {
    await repo.updateTask(task.id, {
      status: "deferred",
      assignedToMemberId: null,
      passedByMemberIds: passedSet,
      aiRationale:
        "Set aside with zero guilt — we'll revisit when the house has extra breathing room.",
    });
    return getDashboardPayload(task.householdId);
  }

  // Non-flexible task: return to pool with Bonus Appreciation tag and gently route to another member
  await repo.updateTask(task.id, {
    status: "unassigned",
    assignedToMemberId: null,
    passedByMemberIds: passedSet,
    bonusAppreciation: true,
  });

  return rebalanceHousehold(task.householdId);
}

export async function quickAddTasksAction(params: {
  householdId?: string | null;
  text: string;
}) {
  const repo = getRepository();
  const household = await resolveHousehold(params.householdId);
  if (!household) return null;

  const { tasks: parsed, usedAI } = await parseQuickAddText(params.text);
  if (parsed.length === 0) {
    return {
      parsedTasks: [],
      usedAI,
      dashboard: await getDashboardPayload(household.id),
    };
  }

  const created = await repo.createTasks(
    parsed.map((p) => ({
      householdId: household.id,
      title: p.title,
      category: p.category,
      baseEffortPoints: p.baseEffortPoints,
      estimatedMinutes: p.estimatedMinutes,
      isInvisibleLabor: p.isInvisibleLabor,
      urgency: p.urgency,
      status: "unassigned",
    }))
  );

  const dashboard = await rebalanceHousehold(household.id);
  return {
    parsedTasks: created,
    usedAI,
    dashboard,
  };
}

export async function createOnboardingHousehold(params: {
  name: string;
  templateId: string;
  members: Array<{
    name: string;
    role: string;
    avatarColor?: string;
    skillPreferences: SkillPreferences;
  }>;
}): Promise<DashboardPayload | null> {
  const repo = getRepository();
  const template = getTemplateById(params.templateId);

  const created = await repo.createHouseholdWithSetup({
    name: params.name.trim() || "Our Home",
    template: template.id,
    fairnessWindowDays: 14,
    members: params.members.map((m, i) => ({
      name: m.name.trim() || `Member ${i + 1}`,
      role: m.role.trim() || "Partner",
      avatarColor: m.avatarColor || AVATAR_PALETTE[i % AVATAR_PALETTE.length],
      skillPreferences: m.skillPreferences,
    })),
    tasks: template.tasks,
  });

  const today = getTodayDateString();
  for (const member of created.members) {
    await repo.upsertCheckIn({
      memberId: member.id,
      date: today,
      energyLevel: 70,
      mood: "steady",
      availableMinutes: 45,
      notes: "",
    });
  }

  return rebalanceHousehold(created.household.id);
}

export async function createSimpleTaskAction(params: {
  householdId?: string | null;
  title: string;
  category: TaskCategory;
  estimatedMinutes: number;
  baseEffortPoints?: number;
  isInvisibleLabor: boolean;
  urgency: TaskUrgency;
  assignedToMemberId?: string | null; // null/undefined => let KinFlow gently balance it
}): Promise<DashboardPayload | null> {
  const repo = getRepository();
  const household = await resolveHousehold(params.householdId);
  if (!household) return null;

  const estimatedMinutes = Math.max(5, Math.min(240, Math.round(params.estimatedMinutes)));
  const baseEffortPoints =
    params.baseEffortPoints !== undefined
      ? Math.max(5, Math.min(50, Math.round(params.baseEffortPoints)))
      : Math.max(5, Math.min(50, Math.round(estimatedMinutes * 0.9)));

  const hasExplicitAssignee = Boolean(params.assignedToMemberId);

  await repo.createTasks([
    {
      householdId: household.id,
      title: params.title.trim(),
      category: params.category,
      baseEffortPoints,
      estimatedMinutes,
      isInvisibleLabor: params.isInvisibleLabor,
      urgency: params.urgency,
      status: hasExplicitAssignee ? "suggested" : "unassigned",
      assignedToMemberId: params.assignedToMemberId ?? null,
      aiRationale: hasExplicitAssignee
        ? "Added directly — no AI needed for this one."
        : null,
    },
  ]);

  if (hasExplicitAssignee) {
    return getDashboardPayload(household.id);
  }
  return rebalanceHousehold(household.id);
}

export async function updateTaskStatusAction(params: {
  taskId: string;
  title?: string;
  category?: TaskCategory;
  estimatedMinutes?: number;
  baseEffortPoints?: number;
  isInvisibleLabor?: boolean;
  urgency?: TaskUrgency;
  status?: TaskStatus;
  assignedToMemberId?: string | null;
  rebalanceIfAuto?: boolean;
}): Promise<DashboardPayload | null> {
  const repo = getRepository();
  const task = await repo.getTaskById(params.taskId);
  if (!task) return null;

  const nextMinutes =
    params.estimatedMinutes !== undefined
      ? Math.max(5, Math.min(240, Math.round(params.estimatedMinutes)))
      : undefined;

  const nextEffort =
    params.baseEffortPoints !== undefined
      ? Math.max(5, Math.min(50, Math.round(params.baseEffortPoints)))
      : nextMinutes !== undefined
        ? Math.max(5, Math.min(50, Math.round(nextMinutes * 0.9)))
        : undefined;

  const switchingToAuto =
    params.rebalanceIfAuto === true && params.assignedToMemberId === null;

  await repo.updateTask(task.id, {
    ...(params.title !== undefined ? { title: params.title.trim() } : {}),
    ...(params.category !== undefined ? { category: params.category } : {}),
    ...(nextMinutes !== undefined ? { estimatedMinutes: nextMinutes } : {}),
    ...(nextEffort !== undefined ? { baseEffortPoints: nextEffort } : {}),
    ...(params.isInvisibleLabor !== undefined
      ? { isInvisibleLabor: params.isInvisibleLabor }
      : {}),
    ...(params.urgency !== undefined ? { urgency: params.urgency } : {}),
    ...(params.status !== undefined
      ? { status: params.status }
      : switchingToAuto
        ? { status: "unassigned" }
        : params.assignedToMemberId
          ? { status: "suggested" }
          : {}),
    ...(params.assignedToMemberId !== undefined
      ? { assignedToMemberId: params.assignedToMemberId }
      : {}),
  });

  if (switchingToAuto) {
    return rebalanceHousehold(task.householdId);
  }
  return getDashboardPayload(task.householdId);
}

export async function deleteTaskAction(
  taskId: string
): Promise<DashboardPayload | null> {
  const repo = getRepository();
  const task = await repo.getTaskById(taskId);
  if (!task) return null;

  await repo.deleteTask(task.id);
  return getDashboardPayload(task.householdId);
}

export async function sendGratitudeAction(params: {
  householdId?: string | null;
  fromMemberId: string;
  toMemberId: string;
  message: string;
  taskId?: string | null;
}): Promise<DashboardPayload | null> {
  const repo = getRepository();
  const household = await resolveHousehold(params.householdId);
  if (!household) return null;

  await repo.createGratitudePing({
    householdId: household.id,
    fromMemberId: params.fromMemberId,
    toMemberId: params.toMemberId,
    message: params.message.trim(),
    taskId: params.taskId ?? null,
  });

  return getDashboardPayload(household.id);
}

export async function updateMemberSkillsAction(params: {
  memberId: string;
  householdId?: string | null;
  skillPreferences: SkillPreferences;
}): Promise<DashboardPayload | null> {
  const repo = getRepository();
  const updated = await repo.updateMemberSkills(
    params.memberId,
    params.skillPreferences
  );
  return rebalanceHousehold(params.householdId ?? updated.householdId);
}
