export const TASK_CATEGORIES = [
  "baby_care",
  "kitchen",
  "cleaning",
  "errands",
  "admin_mental_load",
] as const;

export type TaskCategory = (typeof TASK_CATEGORIES)[number];

export const MOOD_STATES = [
  "energized",
  "steady",
  "tired",
  "overwhelmed",
] as const;

export type MoodState = (typeof MOOD_STATES)[number];

export const TASK_URGENCIES = ["now", "today", "flexible"] as const;
export type TaskUrgency = (typeof TASK_URGENCIES)[number];

export const TASK_PRIORITIES = ["critical", "high", "normal", "low"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TIME_OF_DAY_SLOTS = [
  "morning",
  "midday",
  "evening",
  "anytime",
] as const;
export type TimeOfDaySlot = (typeof TIME_OF_DAY_SLOTS)[number];

export const TASK_RECURRENCES = ["none", "daily", "weekly", "monthly"] as const;
export type TaskRecurrence = (typeof TASK_RECURRENCES)[number];

export const TASK_BUCKETS = ["routine", "supplies_research"] as const;
export type TaskBucket = (typeof TASK_BUCKETS)[number];

export const TASK_STATUSES = [
  "unassigned",
  "suggested",
  "in_progress",
  "completed",
  "deferred",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export type SkillPreferences = Record<TaskCategory, number>; // 1 (Drain Me) .. 5 (Enjoy)

export interface HouseholdDTO {
  id: string;
  name: string;
  template: string;
  fairnessWindowDays: number;
  createdAt: string;
}

export interface MemberDTO {
  id: string;
  householdId: string;
  name: string;
  role: string;
  avatarColor: string;
  usesApp: boolean;
  skillPreferences: SkillPreferences;
}

export interface DailyCheckInDTO {
  id: string;
  memberId: string;
  date: string; // YYYY-MM-DD
  energyLevel: number; // 1-100
  mood: MoodState;
  availableMinutes: number;
  notes: string;
  mercyPassesToday: number;
}

export interface TaskDTO {
  id: string;
  householdId: string;
  title: string;
  category: TaskCategory;
  baseEffortPoints: number; // 5-50
  estimatedMinutes: number;
  isInvisibleLabor: boolean;
  urgency: TaskUrgency;
  priority: TaskPriority;
  dueDate: string | null; // YYYY-MM-DD
  timeOfDay: TimeOfDaySlot;
  recurrence: TaskRecurrence;
  bucket: TaskBucket;
  status: TaskStatus;
  assignedToMemberId: string | null;
  aiRationale: string | null;
  completedAt: string | null;
  actualWeightedPoints: number | null;
  passedByMemberIds: string[];
  bonusAppreciation: boolean;
  createdAt: string;
}

export interface GratitudePingDTO {
  id: string;
  householdId: string;
  fromMemberId: string;
  toMemberId: string;
  fromMemberName?: string;
  toMemberName?: string;
  message: string;
  taskId: string | null;
  createdAt: string;
}

export interface GratitudeNudge {
  targetMemberId: string;
  targetMemberName: string;
  targetUsesApp: boolean;
  topCategories: TaskCategory[];
  sharePercent: number; // Kept private for trigger logic, rendered softly without raw scoreboards
  prompt: string;
  presets: string[];
}

export interface HarmonyPulse {
  harmonyScore: number; // 0-100 collective flow metric (not competitive points)
  status: "in_flow" | "gentle_rebalance" | "rest_mode";
  headline: string;
  subtext: string;
  activeEnergyAverage: number;
  deferredCount: number;
  allExhaustedMode: boolean;
}

export interface DashboardPayload {
  household: HouseholdDTO;
  members: MemberDTO[];
  todayCheckIns: Record<string, DailyCheckInDTO>;
  tasks: TaskDTO[];
  gratitudePings: GratitudePingDTO[];
  harmonyPulse: HarmonyPulse;
  gratitudeNudges: Record<string, GratitudeNudge | null>; // keyed by viewer memberId
  aiMode: "openai" | "deterministic";
}

export const CATEGORY_META: Record<
  TaskCategory,
  { label: string; shortLabel: string; description: string; badgeClass: string }
> = {
  baby_care: {
    label: "Baby & Child Care",
    shortLabel: "Baby Care",
    description: "Feeding, bottles, diapers, soothing & bedtime",
    badgeClass: "bg-[#F3E8E2] text-[#9A4E34] border-[#E5CFC4]",
  },
  kitchen: {
    label: "Kitchen & Meals",
    shortLabel: "Kitchen",
    description: "Cooking, dishes, meal prep & counters",
    badgeClass: "bg-[#E6EFE9] text-[#35634A] border-[#CBE0D2]",
  },
  cleaning: {
    label: "Home & Laundry",
    shortLabel: "Home",
    description: "Tidying, laundry, vacuuming & reset",
    badgeClass: "bg-[#E9ECF4] text-[#41517A] border-[#CFD6EA]",
  },
  errands: {
    label: "Errands & Runs",
    shortLabel: "Errands",
    description: "Groceries, pharmacy, pickups & drop-offs",
    badgeClass: "bg-[#F4EFE1] text-[#7D632B] border-[#E4D8B9]",
  },
  admin_mental_load: {
    label: "Mental Load & Admin",
    shortLabel: "Mental Load",
    description: "Scheduling, bills, inventory & planning",
    badgeClass: "bg-[#EFEAF4] text-[#60497A] border-[#DCD0E8]",
  },
};

export const MOOD_META: Record<
  MoodState,
  { label: string; emoji: string; tone: string; description: string }
> = {
  energized: {
    label: "Energized",
    emoji: "✨",
    tone: "bg-[#E3F0E7] text-[#2F5D44] border-[#BBD8C5]",
    description: "Ready to take on a bigger lift",
  },
  steady: {
    label: "Steady",
    emoji: "🌿",
    tone: "bg-[#EEF1EC] text-[#46574C] border-[#D3DCD1]",
    description: "Balanced pace, happy to chip in",
  },
  tired: {
    label: "Tired",
    emoji: "🌙",
    tone: "bg-[#F5ECE2] text-[#8B5A38] border-[#E4CEB8]",
    description: "Prefer lighter, gentle tasks",
  },
  overwhelmed: {
    label: "Overwhelmed",
    emoji: "🫧",
    tone: "bg-[#F1E8EC] text-[#7A4458] border-[#DFC9D2]",
    description: "Protection mode — keeping load minimal",
  },
};

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; shortLabel: string; hint: string; badgeClass: string; weight: number }
> = {
  critical: {
    label: "Critical (Financial / Return / Urgent)",
    shortLabel: "Critical",
    hint: "Returns, bills, taxes, medical, strict deadlines",
    badgeClass: "bg-[#F9E6DE] text-[#9A3F25] border-[#E7BFA9]",
    weight: 4,
  },
  high: {
    label: "High Priority",
    shortLabel: "High",
    hint: "Time-sensitive or high-impact one-time task",
    badgeClass: "bg-[#FBF0DC] text-[#8A5A1A] border-[#E8D0A3]",
    weight: 3,
  },
  normal: {
    label: "Normal",
    shortLabel: "Normal",
    hint: "Regular household task",
    badgeClass: "bg-[#F2EFE9] text-[#57534E] border-[#DFD8CC]",
    weight: 2,
  },
  low: {
    label: "Low / Whenever",
    shortLabel: "Low",
    hint: "Nice-to-have when bandwidth is open",
    badgeClass: "bg-[#EEF1F5] text-[#5B677A] border-[#D5DCE6]",
    weight: 1,
  },
};

export const TIME_OF_DAY_META: Record<
  TimeOfDaySlot,
  { label: string; window: string; emoji: string }
> = {
  morning: { label: "Morning", window: "7:00 – 10:30 AM", emoji: "☀️" },
  midday: { label: "Midday Pockets", window: "10:30 AM – 5:30 PM", emoji: "🌤️" },
  evening: { label: "Evening & 10 PM Wind-Down", window: "5:30 – 10:00 PM", emoji: "🌙" },
  anytime: { label: "Flexible Anytime", window: "Whenever open", emoji: "🌿" },
};

export const AVATAR_PALETTE = [
  "#6B8E78", // Sage
  "#C47457", // Terracotta
  "#64749B", // Muted Indigo
  "#B58D5B", // Warm Ochre
  "#8A6E94", // Soft Plum
];

export const DEFAULT_SKILL_PREFERENCES: SkillPreferences = {
  baby_care: 3,
  kitchen: 3,
  cleaning: 3,
  errands: 3,
  admin_mental_load: 3,
};

export function getTodayDateString(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
