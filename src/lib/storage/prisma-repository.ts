import { prisma } from "./prisma-client";
import {
  CreateGratitudeInput,
  CreateHouseholdInput,
  CreateTaskInput,
  KinFlowRepository,
  UpdateTaskInput,
  UpsertCheckInInput,
} from "./repository";
import {
  DailyCheckInDTO,
  DEFAULT_SKILL_PREFERENCES,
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

function parseSkillPreferences(raw: string): SkillPreferences {
  try {
    const parsed = JSON.parse(raw) as Partial<SkillPreferences>;
    return { ...DEFAULT_SKILL_PREFERENCES, ...parsed };
  } catch {
    return { ...DEFAULT_SKILL_PREFERENCES };
  }
}

function parseStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapHousehold(row: {
  id: string;
  name: string;
  template: string;
  fairnessWindowDays: number;
  createdAt: Date;
}): HouseholdDTO {
  return {
    id: row.id,
    name: row.name,
    template: row.template,
    fairnessWindowDays: row.fairnessWindowDays,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapMember(row: {
  id: string;
  householdId: string;
  name: string;
  role: string;
  avatarColor: string;
  usesApp: boolean;
  skillPreferences: string;
}): MemberDTO {
  return {
    id: row.id,
    householdId: row.householdId,
    name: row.name,
    role: row.role,
    avatarColor: row.avatarColor,
    usesApp: row.usesApp,
    skillPreferences: parseSkillPreferences(row.skillPreferences),
  };
}

function mapCheckIn(row: {
  id: string;
  memberId: string;
  date: string;
  energyLevel: number;
  mood: string;
  availableMinutes: number;
  notes: string;
  mercyPassesToday: number;
}): DailyCheckInDTO {
  return {
    id: row.id,
    memberId: row.memberId,
    date: row.date,
    energyLevel: row.energyLevel,
    mood: row.mood as MoodState,
    availableMinutes: row.availableMinutes,
    notes: row.notes,
    mercyPassesToday: row.mercyPassesToday,
  };
}

function mapTask(row: {
  id: string;
  householdId: string;
  title: string;
  category: string;
  baseEffortPoints: number;
  estimatedMinutes: number;
  isInvisibleLabor: boolean;
  urgency: string;
  priority: string;
  dueDate: string | null;
  timeOfDay: string;
  recurrence: string;
  bucket: string;
  status: string;
  assignedToMemberId: string | null;
  aiRationale: string | null;
  completedAt: Date | null;
  actualWeightedPoints: number | null;
  passedByMemberIds: string;
  bonusAppreciation: boolean;
  createdAt: Date;
}): TaskDTO {
  return {
    id: row.id,
    householdId: row.householdId,
    title: row.title,
    category: row.category as TaskCategory,
    baseEffortPoints: row.baseEffortPoints,
    estimatedMinutes: row.estimatedMinutes,
    isInvisibleLabor: row.isInvisibleLabor,
    urgency: row.urgency as TaskUrgency,
    priority: (row.priority as TaskPriority) || "normal",
    dueDate: row.dueDate ?? null,
    timeOfDay: (row.timeOfDay as TimeOfDaySlot) || "anytime",
    recurrence: (row.recurrence as TaskRecurrence) || "none",
    bucket: (row.bucket as TaskBucket) || "routine",
    status: row.status as TaskStatus,
    assignedToMemberId: row.assignedToMemberId,
    aiRationale: row.aiRationale,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    actualWeightedPoints: row.actualWeightedPoints,
    passedByMemberIds: parseStringArray(row.passedByMemberIds),
    bonusAppreciation: row.bonusAppreciation,
    createdAt: row.createdAt.toISOString(),
  };
}

export class PrismaKinFlowRepository implements KinFlowRepository {
  async getPrimaryHousehold(): Promise<HouseholdDTO | null> {
    const row = await prisma.household.findFirst({
      orderBy: { createdAt: "desc" },
    });
    return row ? mapHousehold(row) : null;
  }

  async getHouseholdById(id: string): Promise<HouseholdDTO | null> {
    const row = await prisma.household.findUnique({ where: { id } });
    return row ? mapHousehold(row) : null;
  }

  async createHouseholdWithSetup(input: CreateHouseholdInput): Promise<{
    household: HouseholdDTO;
    members: MemberDTO[];
    tasks: TaskDTO[];
  }> {
    return prisma.$transaction(async (tx) => {
      const household = await tx.household.create({
        data: {
          name: input.name,
          template: input.template,
          fairnessWindowDays: input.fairnessWindowDays ?? 14,
        },
      });

      const createdMembers = [];
      for (const m of input.members) {
        const created = await tx.member.create({
          data: {
            householdId: household.id,
            name: m.name,
            role: m.role,
            avatarColor: m.avatarColor,
            usesApp: m.usesApp ?? true,
            skillPreferences: JSON.stringify(m.skillPreferences),
          },
        });
        createdMembers.push(created);
      }

      const createdTasks = [];
      for (const t of input.tasks) {
        const created = await tx.task.create({
          data: {
            householdId: household.id,
            title: t.title,
            category: t.category,
            baseEffortPoints: t.baseEffortPoints,
            estimatedMinutes: t.estimatedMinutes,
            isInvisibleLabor: t.isInvisibleLabor,
            urgency: t.urgency,
            status: "unassigned",
          },
        });
        createdTasks.push(created);
      }

      return {
        household: mapHousehold(household),
        members: createdMembers.map(mapMember),
        tasks: createdTasks.map(mapTask),
      };
    });
  }

  async getMembers(householdId: string): Promise<MemberDTO[]> {
    const rows = await prisma.member.findMany({
      where: { householdId },
      orderBy: { createdAt: "asc" },
    });
    return rows.map(mapMember);
  }

  async updateMemberSkills(
    memberId: string,
    skillPreferences: SkillPreferences
  ): Promise<MemberDTO> {
    const row = await prisma.member.update({
      where: { id: memberId },
      data: { skillPreferences: JSON.stringify(skillPreferences) },
    });
    return mapMember(row);
  }

  async getCheckInsForDate(
    householdId: string,
    date: string
  ): Promise<DailyCheckInDTO[]> {
    const rows = await prisma.dailyCheckIn.findMany({
      where: {
        date,
        member: { householdId },
      },
    });
    return rows.map(mapCheckIn);
  }

  async upsertCheckIn(input: UpsertCheckInInput): Promise<DailyCheckInDTO> {
    const existing = await prisma.dailyCheckIn.findUnique({
      where: {
        memberId_date: {
          memberId: input.memberId,
          date: input.date,
        },
      },
    });

    const row = await prisma.dailyCheckIn.upsert({
      where: {
        memberId_date: {
          memberId: input.memberId,
          date: input.date,
        },
      },
      create: {
        memberId: input.memberId,
        date: input.date,
        energyLevel: Math.max(1, Math.min(100, Math.round(input.energyLevel))),
        mood: input.mood,
        availableMinutes: Math.max(0, Math.round(input.availableMinutes)),
        notes: input.notes ?? "",
        mercyPassesToday: input.incrementMercyPasses ? 1 : 0,
      },
      update: {
        energyLevel: Math.max(1, Math.min(100, Math.round(input.energyLevel))),
        mood: input.mood,
        availableMinutes: Math.max(0, Math.round(input.availableMinutes)),
        notes: input.notes ?? existing?.notes ?? "",
        mercyPassesToday: input.incrementMercyPasses
          ? (existing?.mercyPassesToday ?? 0) + 1
          : existing?.mercyPassesToday ?? 0,
      },
    });

    return mapCheckIn(row);
  }

  async getTasks(householdId: string): Promise<TaskDTO[]> {
    const rows = await prisma.task.findMany({
      where: { householdId },
      orderBy: [{ createdAt: "desc" }],
    });
    return rows.map(mapTask);
  }

  async getTaskById(taskId: string): Promise<TaskDTO | null> {
    const row = await prisma.task.findUnique({ where: { id: taskId } });
    return row ? mapTask(row) : null;
  }

  async createTasks(inputs: CreateTaskInput[]): Promise<TaskDTO[]> {
    const created = await prisma.$transaction(
      inputs.map((input) =>
        prisma.task.create({
          data: {
            householdId: input.householdId,
            title: input.title,
            category: input.category,
            baseEffortPoints: Math.max(5, Math.min(50, input.baseEffortPoints)),
            estimatedMinutes: Math.max(5, input.estimatedMinutes),
            isInvisibleLabor: input.isInvisibleLabor,
            urgency: input.urgency,
            priority: input.priority ?? "normal",
            dueDate: input.dueDate ?? null,
            timeOfDay: input.timeOfDay ?? "anytime",
            recurrence: input.recurrence ?? "none",
            bucket: input.bucket ?? "routine",
            status: input.status ?? "unassigned",
            assignedToMemberId: input.assignedToMemberId ?? null,
            aiRationale: input.aiRationale ?? null,
            completedAt: input.completedAt ?? null,
            actualWeightedPoints: input.actualWeightedPoints ?? null,
          },
        })
      )
    );
    return created.map(mapTask);
  }

  async updateTask(taskId: string, patch: UpdateTaskInput): Promise<TaskDTO> {
    const row = await prisma.task.update({
      where: { id: taskId },
      data: {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.category !== undefined ? { category: patch.category } : {}),
        ...(patch.baseEffortPoints !== undefined
          ? { baseEffortPoints: patch.baseEffortPoints }
          : {}),
        ...(patch.estimatedMinutes !== undefined
          ? { estimatedMinutes: patch.estimatedMinutes }
          : {}),
        ...(patch.isInvisibleLabor !== undefined
          ? { isInvisibleLabor: patch.isInvisibleLabor }
          : {}),
        ...(patch.urgency !== undefined ? { urgency: patch.urgency } : {}),
        ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
        ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
        ...(patch.timeOfDay !== undefined ? { timeOfDay: patch.timeOfDay } : {}),
        ...(patch.recurrence !== undefined ? { recurrence: patch.recurrence } : {}),
        ...(patch.bucket !== undefined ? { bucket: patch.bucket } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.assignedToMemberId !== undefined
          ? { assignedToMemberId: patch.assignedToMemberId }
          : {}),
        ...(patch.aiRationale !== undefined
          ? { aiRationale: patch.aiRationale }
          : {}),
        ...(patch.completedAt !== undefined
          ? { completedAt: patch.completedAt }
          : {}),
        ...(patch.actualWeightedPoints !== undefined
          ? { actualWeightedPoints: patch.actualWeightedPoints }
          : {}),
        ...(patch.passedByMemberIds !== undefined
          ? { passedByMemberIds: JSON.stringify(patch.passedByMemberIds) }
          : {}),
        ...(patch.bonusAppreciation !== undefined
          ? { bonusAppreciation: patch.bonusAppreciation }
          : {}),
      },
    });
    return mapTask(row);
  }

  async deleteTask(taskId: string): Promise<void> {
    await prisma.task.delete({ where: { id: taskId } });
  }

  async bulkUpdateTaskAssignments(
    updates: Array<{
      taskId: string;
      status: TaskStatus;
      assignedToMemberId: string | null;
      aiRationale: string | null;
      bonusAppreciation?: boolean;
    }>
  ): Promise<void> {
    if (updates.length === 0) return;
    await prisma.$transaction(
      updates.map((u) =>
        prisma.task.update({
          where: { id: u.taskId },
          data: {
            status: u.status,
            assignedToMemberId: u.assignedToMemberId,
            aiRationale: u.aiRationale,
            ...(u.bonusAppreciation !== undefined
              ? { bonusAppreciation: u.bonusAppreciation }
              : {}),
          },
        })
      )
    );
  }

  async getRecentGratitude(
    householdId: string,
    limit = 12
  ): Promise<GratitudePingDTO[]> {
    const rows = await prisma.gratitudePing.findMany({
      where: { householdId },
      include: {
        fromMember: { select: { name: true } },
        toMember: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return rows.map((row) => ({
      id: row.id,
      householdId: row.householdId,
      fromMemberId: row.fromMemberId,
      toMemberId: row.toMemberId,
      fromMemberName: row.fromMember.name,
      toMemberName: row.toMember.name,
      message: row.message,
      taskId: row.taskId,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async createGratitudePing(
    input: CreateGratitudeInput
  ): Promise<GratitudePingDTO> {
    const row = await prisma.gratitudePing.create({
      data: {
        householdId: input.householdId,
        fromMemberId: input.fromMemberId,
        toMemberId: input.toMemberId,
        message: input.message,
        taskId: input.taskId ?? null,
      },
      include: {
        fromMember: { select: { name: true } },
        toMember: { select: { name: true } },
      },
    });

    return {
      id: row.id,
      householdId: row.householdId,
      fromMemberId: row.fromMemberId,
      toMemberId: row.toMemberId,
      fromMemberName: row.fromMember.name,
      toMemberName: row.toMember.name,
      message: row.message,
      taskId: row.taskId,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
