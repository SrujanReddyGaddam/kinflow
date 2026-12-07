import {
  DailyCheckInDTO,
  GratitudePingDTO,
  HouseholdDTO,
  MemberDTO,
  MoodState,
  SkillPreferences,
  TaskBucket,
  TaskCategory,
  TaskDTO,
  TaskPriority,
  TaskRecurrence,
  TaskStatus,
  TaskUrgency,
  TimeOfDaySlot,
} from "@/lib/types";

export interface CreateHouseholdInput {
  name: string;
  template: string;
  fairnessWindowDays?: number;
  members: Array<{
    name: string;
    role: string;
    avatarColor: string;
    usesApp?: boolean;
    skillPreferences: SkillPreferences;
  }>;
  tasks: Array<{
    title: string;
    category: TaskCategory;
    baseEffortPoints: number;
    estimatedMinutes: number;
    isInvisibleLabor: boolean;
    urgency: TaskUrgency;
  }>;
}

export interface UpsertCheckInInput {
  memberId: string;
  date: string;
  energyLevel: number;
  mood: MoodState;
  availableMinutes: number;
  notes?: string;
  incrementMercyPasses?: boolean;
}

export interface CreateTaskInput {
  householdId: string;
  title: string;
  category: TaskCategory;
  baseEffortPoints: number;
  estimatedMinutes: number;
  isInvisibleLabor: boolean;
  urgency: TaskUrgency;
  priority?: TaskPriority;
  dueDate?: string | null;
  timeOfDay?: TimeOfDaySlot;
  recurrence?: TaskRecurrence;
  bucket?: TaskBucket;
  status?: TaskStatus;
  assignedToMemberId?: string | null;
  aiRationale?: string | null;
  completedAt?: Date | null;
  actualWeightedPoints?: number | null;
}

export interface UpdateTaskInput {
  title?: string;
  category?: TaskCategory;
  baseEffortPoints?: number;
  estimatedMinutes?: number;
  isInvisibleLabor?: boolean;
  urgency?: TaskUrgency;
  priority?: TaskPriority;
  dueDate?: string | null;
  timeOfDay?: TimeOfDaySlot;
  recurrence?: TaskRecurrence;
  bucket?: TaskBucket;
  status?: TaskStatus;
  assignedToMemberId?: string | null;
  aiRationale?: string | null;
  completedAt?: Date | null;
  actualWeightedPoints?: number | null;
  passedByMemberIds?: string[];
  bonusAppreciation?: boolean;
}

export interface CreateGratitudeInput {
  householdId: string;
  fromMemberId: string;
  toMemberId: string;
  message: string;
  taskId?: string | null;
}

/**
 * Storage-agnostic repository interface for KinFlow.
 * Defaults to local SQLite via Prisma (`PrismaKinFlowRepository`),
 * and can be swapped with a Supabase/PostgreSQL adapter without
 * changing business logic or API routes.
 */
export interface KinFlowRepository {
  getPrimaryHousehold(): Promise<HouseholdDTO | null>;
  getHouseholdById(id: string): Promise<HouseholdDTO | null>;
  createHouseholdWithSetup(input: CreateHouseholdInput): Promise<{
    household: HouseholdDTO;
    members: MemberDTO[];
    tasks: TaskDTO[];
  }>;

  getMembers(householdId: string): Promise<MemberDTO[]>;
  updateMemberSkills(
    memberId: string,
    skillPreferences: SkillPreferences
  ): Promise<MemberDTO>;

  getCheckInsForDate(
    householdId: string,
    date: string
  ): Promise<DailyCheckInDTO[]>;
  upsertCheckIn(input: UpsertCheckInInput): Promise<DailyCheckInDTO>;

  getTasks(householdId: string): Promise<TaskDTO[]>;
  getTaskById(taskId: string): Promise<TaskDTO | null>;
  createTasks(inputs: CreateTaskInput[]): Promise<TaskDTO[]>;
  updateTask(taskId: string, patch: UpdateTaskInput): Promise<TaskDTO>;
  deleteTask(taskId: string): Promise<void>;
  bulkUpdateTaskAssignments(
    updates: Array<{
      taskId: string;
      status: TaskStatus;
      assignedToMemberId: string | null;
      aiRationale: string | null;
      bonusAppreciation?: boolean;
    }>
  ): Promise<void>;

  getRecentGratitude(
    householdId: string,
    limit?: number
  ): Promise<GratitudePingDTO[]>;
  createGratitudePing(input: CreateGratitudeInput): Promise<GratitudePingDTO>;
}
