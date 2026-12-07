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

interface HouseholdRow {
  id: string;
  name: string;
  template: string;
  fairness_window_days: number;
  created_at: string;
}

interface MemberRow {
  id: string;
  household_id: string;
  name: string;
  role: string;
  avatar_color: string;
  uses_app?: boolean;
  skill_preferences: Partial<SkillPreferences> | string;
}

interface CheckInRow {
  id: string;
  member_id: string;
  date: string;
  energy_level: number;
  mood: string;
  available_minutes: number;
  notes: string;
  mercy_passes_today: number;
}

interface TaskRow {
  id: string;
  household_id: string;
  title: string;
  category: string;
  base_effort_points: number;
  estimated_minutes: number;
  is_invisible_labor: boolean;
  urgency: string;
  priority?: string;
  due_date?: string | null;
  time_of_day?: string;
  recurrence?: string;
  bucket?: string;
  status: string;
  assigned_to_member_id: string | null;
  ai_rationale: string | null;
  completed_at: string | null;
  actual_weighted_points: number | null;
  passed_by_member_ids: string[] | string;
  bonus_appreciation: boolean;
  created_at: string;
}

interface GratitudeRow {
  id: string;
  household_id: string;
  from_member_id: string;
  to_member_id: string;
  message: string;
  task_id: string | null;
  created_at: string;
}

function normalizeSkills(raw: Partial<SkillPreferences> | string): SkillPreferences {
  if (typeof raw === "string") {
    try {
      return { ...DEFAULT_SKILL_PREFERENCES, ...(JSON.parse(raw) as Partial<SkillPreferences>) };
    } catch {
      return { ...DEFAULT_SKILL_PREFERENCES };
    }
  }
  return { ...DEFAULT_SKILL_PREFERENCES, ...(raw ?? {}) };
}

function normalizeStringArray(raw: string[] | string): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapHousehold(row: HouseholdRow): HouseholdDTO {
  return {
    id: row.id,
    name: row.name,
    template: row.template,
    fairnessWindowDays: row.fairness_window_days,
    createdAt: row.created_at,
  };
}

function mapMember(row: MemberRow): MemberDTO {
  return {
    id: row.id,
    householdId: row.household_id,
    name: row.name,
    role: row.role,
    avatarColor: row.avatar_color,
    usesApp: row.uses_app !== false,
    skillPreferences: normalizeSkills(row.skill_preferences),
  };
}

function mapCheckIn(row: CheckInRow): DailyCheckInDTO {
  return {
    id: row.id,
    memberId: row.member_id,
    date: row.date,
    energyLevel: row.energy_level,
    mood: row.mood as MoodState,
    availableMinutes: row.available_minutes,
    notes: row.notes ?? "",
    mercyPassesToday: row.mercy_passes_today ?? 0,
  };
}

function mapTask(row: TaskRow): TaskDTO {
  return {
    id: row.id,
    householdId: row.household_id,
    title: row.title,
    category: row.category as TaskCategory,
    baseEffortPoints: row.base_effort_points,
    estimatedMinutes: row.estimated_minutes,
    isInvisibleLabor: Boolean(row.is_invisible_labor),
    urgency: row.urgency as TaskUrgency,
    priority: (row.priority as TaskPriority) || "normal",
    dueDate: row.due_date ?? null,
    timeOfDay: (row.time_of_day as TimeOfDaySlot) || "anytime",
    recurrence: (row.recurrence as TaskRecurrence) || "none",
    bucket: (row.bucket as TaskBucket) || "routine",
    status: row.status as TaskStatus,
    assignedToMemberId: row.assigned_to_member_id,
    aiRationale: row.ai_rationale,
    completedAt: row.completed_at,
    actualWeightedPoints: row.actual_weighted_points,
    passedByMemberIds: normalizeStringArray(row.passed_by_member_ids),
    bonusAppreciation: Boolean(row.bonus_appreciation),
    createdAt: row.created_at,
  };
}

/**
 * Supabase PostgreSQL implementation of KinFlowRepository using PostgREST.
 * Works cleanly in Vercel Serverless Functions and local dev with zero connection-pool overhead.
 */
export class SupabaseKinFlowRepository implements KinFlowRepository {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(url: string, apiKey: string) {
    this.baseUrl = `${url.replace(/\/$/, "")}/rest/v1`;
    this.apiKey = apiKey;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    const base: Record<string, string> = {
      apikey: this.apiKey,
      "Content-Type": "application/json",
    };
    // Legacy JWT keys (anon / service_role) also require Authorization Bearer
    if (this.apiKey.startsWith("eyJ")) {
      base["Authorization"] = `Bearer ${this.apiKey}`;
    }
    return { ...base, ...extra };
  }

  private async request<T>(
    path: string,
    init?: {
      method?: string;
      body?: unknown;
      prefer?: string;
    }
  ): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: init?.method ?? "GET",
      headers: this.headers(init?.prefer ? { Prefer: init.prefer } : undefined),
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Supabase request failed (${res.status}) ${path}: ${errText}`);
    }

    if (res.status === 204) {
      return undefined as T;
    }
    const text = await res.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  }

  async getPrimaryHousehold(): Promise<HouseholdDTO | null> {
    const rows = await this.request<HouseholdRow[]>(
      "/households?select=*&order=created_at.desc&limit=1"
    );
    return rows[0] ? mapHousehold(rows[0]) : null;
  }

  async getHouseholdById(id: string): Promise<HouseholdDTO | null> {
    const rows = await this.request<HouseholdRow[]>(
      `/households?select=*&id=eq.${encodeURIComponent(id)}&limit=1`
    );
    return rows[0] ? mapHousehold(rows[0]) : null;
  }

  async createHouseholdWithSetup(input: CreateHouseholdInput): Promise<{
    household: HouseholdDTO;
    members: MemberDTO[];
    tasks: TaskDTO[];
  }> {
    const [householdRow] = await this.request<HouseholdRow[]>("/households", {
      method: "POST",
      prefer: "return=representation",
      body: {
        name: input.name,
        template: input.template,
        fairness_window_days: input.fairnessWindowDays ?? 14,
      },
    });

    const memberRows =
      input.members.length > 0
        ? await this.request<MemberRow[]>("/members", {
            method: "POST",
            prefer: "return=representation",
            body: input.members.map((m) => ({
              household_id: householdRow.id,
              name: m.name,
              role: m.role,
              avatar_color: m.avatarColor,
              uses_app: m.usesApp ?? true,
              skill_preferences: m.skillPreferences,
            })),
          })
        : [];

    const taskRows =
      input.tasks.length > 0
        ? await this.request<TaskRow[]>("/tasks", {
            method: "POST",
            prefer: "return=representation",
            body: input.tasks.map((t) => ({
              household_id: householdRow.id,
              title: t.title,
              category: t.category,
              base_effort_points: t.baseEffortPoints,
              estimated_minutes: t.estimatedMinutes,
              is_invisible_labor: t.isInvisibleLabor,
              urgency: t.urgency,
              status: "unassigned",
            })),
          })
        : [];

    return {
      household: mapHousehold(householdRow),
      members: memberRows.map(mapMember),
      tasks: taskRows.map(mapTask),
    };
  }

  async getMembers(householdId: string): Promise<MemberDTO[]> {
    const rows = await this.request<MemberRow[]>(
      `/members?select=*&household_id=eq.${encodeURIComponent(householdId)}&order=created_at.asc`
    );
    return rows.map(mapMember);
  }

  async updateMemberSkills(
    memberId: string,
    skillPreferences: SkillPreferences
  ): Promise<MemberDTO> {
    const [row] = await this.request<MemberRow[]>(
      `/members?id=eq.${encodeURIComponent(memberId)}`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: { skill_preferences: skillPreferences },
      }
    );
    return mapMember(row);
  }

  async getCheckInsForDate(
    householdId: string,
    date: string
  ): Promise<DailyCheckInDTO[]> {
    const members = await this.getMembers(householdId);
    if (members.length === 0) return [];

    const inList = members.map((m) => m.id).join(",");
    const rows = await this.request<CheckInRow[]>(
      `/daily_check_ins?select=*&date=eq.${encodeURIComponent(date)}&member_id=in.(${encodeURIComponent(inList)})`
    );
    return rows.map(mapCheckIn);
  }

  async upsertCheckIn(input: UpsertCheckInInput): Promise<DailyCheckInDTO> {
    const existingRows = await this.request<CheckInRow[]>(
      `/daily_check_ins?select=*&member_id=eq.${encodeURIComponent(input.memberId)}&date=eq.${encodeURIComponent(input.date)}&limit=1`
    );
    const existing = existingRows[0];

    const mercyPassesToday = input.incrementMercyPasses
      ? (existing?.mercy_passes_today ?? 0) + 1
      : existing?.mercy_passes_today ?? 0;

    const [row] = await this.request<CheckInRow[]>(
      "/daily_check_ins?on_conflict=member_id,date",
      {
        method: "POST",
        prefer: "resolution=merge-duplicates,return=representation",
        body: {
          member_id: input.memberId,
          date: input.date,
          energy_level: Math.max(1, Math.min(100, Math.round(input.energyLevel))),
          mood: input.mood,
          available_minutes: Math.max(0, Math.round(input.availableMinutes)),
          notes: input.notes ?? existing?.notes ?? "",
          mercy_passes_today: mercyPassesToday,
        },
      }
    );

    return mapCheckIn(row);
  }

  async getTasks(householdId: string): Promise<TaskDTO[]> {
    const rows = await this.request<TaskRow[]>(
      `/tasks?select=*&household_id=eq.${encodeURIComponent(householdId)}&order=created_at.desc`
    );
    return rows.map(mapTask);
  }

  async getTaskById(taskId: string): Promise<TaskDTO | null> {
    const rows = await this.request<TaskRow[]>(
      `/tasks?select=*&id=eq.${encodeURIComponent(taskId)}&limit=1`
    );
    return rows[0] ? mapTask(rows[0]) : null;
  }

  async createTasks(inputs: CreateTaskInput[]): Promise<TaskDTO[]> {
    if (inputs.length === 0) return [];
    const rows = await this.request<TaskRow[]>("/tasks", {
      method: "POST",
      prefer: "return=representation",
      body: inputs.map((input) => ({
        household_id: input.householdId,
        title: input.title,
        category: input.category,
        base_effort_points: Math.max(5, Math.min(50, input.baseEffortPoints)),
        estimated_minutes: Math.max(5, input.estimatedMinutes),
        is_invisible_labor: input.isInvisibleLabor,
        urgency: input.urgency,
        priority: input.priority ?? "normal",
        due_date: input.dueDate ?? null,
        time_of_day: input.timeOfDay ?? "anytime",
        recurrence: input.recurrence ?? "none",
        bucket: input.bucket ?? "routine",
        status: input.status ?? "unassigned",
        assigned_to_member_id: input.assignedToMemberId ?? null,
        ai_rationale: input.aiRationale ?? null,
        completed_at: input.completedAt ? input.completedAt.toISOString() : null,
        actual_weighted_points: input.actualWeightedPoints ?? null,
      })),
    });
    return rows.map(mapTask);
  }

  async updateTask(taskId: string, patch: UpdateTaskInput): Promise<TaskDTO> {
    const body: Record<string, unknown> = {};
    if (patch.title !== undefined) body.title = patch.title;
    if (patch.category !== undefined) body.category = patch.category;
    if (patch.baseEffortPoints !== undefined)
      body.base_effort_points = patch.baseEffortPoints;
    if (patch.estimatedMinutes !== undefined)
      body.estimated_minutes = patch.estimatedMinutes;
    if (patch.isInvisibleLabor !== undefined)
      body.is_invisible_labor = patch.isInvisibleLabor;
    if (patch.urgency !== undefined) body.urgency = patch.urgency;
    if (patch.priority !== undefined) body.priority = patch.priority;
    if (patch.dueDate !== undefined) body.due_date = patch.dueDate;
    if (patch.timeOfDay !== undefined) body.time_of_day = patch.timeOfDay;
    if (patch.recurrence !== undefined) body.recurrence = patch.recurrence;
    if (patch.bucket !== undefined) body.bucket = patch.bucket;
    if (patch.status !== undefined) body.status = patch.status;
    if (patch.assignedToMemberId !== undefined)
      body.assigned_to_member_id = patch.assignedToMemberId;
    if (patch.aiRationale !== undefined) body.ai_rationale = patch.aiRationale;
    if (patch.completedAt !== undefined)
      body.completed_at = patch.completedAt
        ? patch.completedAt.toISOString()
        : null;
    if (patch.actualWeightedPoints !== undefined)
      body.actual_weighted_points = patch.actualWeightedPoints;
    if (patch.passedByMemberIds !== undefined)
      body.passed_by_member_ids = patch.passedByMemberIds;
    if (patch.bonusAppreciation !== undefined)
      body.bonus_appreciation = patch.bonusAppreciation;

    const [row] = await this.request<TaskRow[]>(
      `/tasks?id=eq.${encodeURIComponent(taskId)}`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body,
      }
    );
    return mapTask(row);
  }

  async deleteTask(taskId: string): Promise<void> {
    await this.request<void>(`/tasks?id=eq.${encodeURIComponent(taskId)}`, {
      method: "DELETE",
      prefer: "return=minimal",
    });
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
    await Promise.all(
      updates.map((u) =>
        this.request<void>(`/tasks?id=eq.${encodeURIComponent(u.taskId)}`, {
          method: "PATCH",
          prefer: "return=minimal",
          body: {
            status: u.status,
            assigned_to_member_id: u.assignedToMemberId,
            ai_rationale: u.aiRationale,
            ...(u.bonusAppreciation !== undefined
              ? { bonus_appreciation: u.bonusAppreciation }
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
    const [rows, members] = await Promise.all([
      this.request<GratitudeRow[]>(
        `/gratitude_pings?select=*&household_id=eq.${encodeURIComponent(householdId)}&order=created_at.desc&limit=${limit}`
      ),
      this.getMembers(householdId),
    ]);
    const memberNames = new Map(members.map((m) => [m.id, m.name]));

    return rows.map((row) => ({
      id: row.id,
      householdId: row.household_id,
      fromMemberId: row.from_member_id,
      toMemberId: row.to_member_id,
      fromMemberName: memberNames.get(row.from_member_id) ?? "Family",
      toMemberName: memberNames.get(row.to_member_id) ?? "Family",
      message: row.message,
      taskId: row.task_id,
      createdAt: row.created_at,
    }));
  }

  async createGratitudePing(
    input: CreateGratitudeInput
  ): Promise<GratitudePingDTO> {
    const [[row], members] = await Promise.all([
      this.request<GratitudeRow[]>("/gratitude_pings", {
        method: "POST",
        prefer: "return=representation",
        body: {
          household_id: input.householdId,
          from_member_id: input.fromMemberId,
          to_member_id: input.toMemberId,
          message: input.message,
          task_id: input.taskId ?? null,
        },
      }),
      this.getMembers(input.householdId),
    ]);
    const memberNames = new Map(members.map((m) => [m.id, m.name]));

    return {
      id: row.id,
      householdId: row.household_id,
      fromMemberId: row.from_member_id,
      toMemberId: row.to_member_id,
      fromMemberName: memberNames.get(row.from_member_id) ?? "Family",
      toMemberName: memberNames.get(row.to_member_id) ?? "Family",
      message: row.message,
      taskId: row.task_id,
      createdAt: row.created_at,
    };
  }
}
