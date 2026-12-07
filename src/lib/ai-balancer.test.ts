import { describe, expect, it } from "vitest";
import {
  calculateDynamicEffortMultiplier,
  calculateWeightedCompletionPoints,
  computeGratitudeNudges,
  rebalanceHouseholdTasks,
} from "./ai-balancer";
import { DailyCheckInDTO, MemberDTO, TaskDTO } from "./types";

const BASE_NOW = new Date("2026-12-05T18:00:00Z");

const maya: MemberDTO = {
  id: "maya",
  householdId: "hh-1",
  name: "Maya",
  role: "Partner",
  avatarColor: "#6B8E78",
  usesApp: true,
  skillPreferences: {
    baby_care: 5,
    kitchen: 3,
    cleaning: 2,
    errands: 3,
    admin_mental_load: 4,
  },
};

const alex: MemberDTO = {
  id: "alex",
  householdId: "hh-1",
  name: "Alex",
  role: "Partner",
  avatarColor: "#C47457",
  usesApp: true,
  skillPreferences: {
    baby_care: 3,
    kitchen: 5,
    cleaning: 4,
    errands: 5,
    admin_mental_load: 2,
  },
};

function makeTask(overrides: Partial<TaskDTO> & { id: string; title: string }): TaskDTO {
  return {
    householdId: "hh-1",
    category: "kitchen",
    baseEffortPoints: 20,
    estimatedMinutes: 20,
    isInvisibleLabor: false,
    urgency: "today",
    priority: "normal",
    dueDate: null,
    timeOfDay: "anytime",
    recurrence: "none",
    bucket: "routine",
    status: "unassigned",
    assignedToMemberId: null,
    aiRationale: null,
    completedAt: null,
    actualWeightedPoints: null,
    passedByMemberIds: [],
    bonusAppreciation: false,
    createdAt: BASE_NOW.toISOString(),
    ...overrides,
  };
}

function makeCheckIn(
  memberId: string,
  overrides: Partial<DailyCheckInDTO> = {}
): DailyCheckInDTO {
  return {
    id: `ci-${memberId}`,
    memberId,
    date: "2026-12-05",
    energyLevel: 70,
    mood: "steady",
    availableMinutes: 60,
    notes: "",
    mercyPassesToday: 0,
    ...overrides,
  };
}

describe("KinFlow AI Load-Balancing Engine", () => {
  it("applies 1.8x dynamic effort multiplier when energy < 35% or mood is overwhelmed on high-friction tasks", () => {
    expect(calculateDynamicEffortMultiplier(25, "tired", true)).toBe(1.8);
    expect(calculateDynamicEffortMultiplier(60, "overwhelmed", true)).toBe(1.8);
    expect(calculateDynamicEffortMultiplier(75, "steady", true)).toBe(1.0);
    expect(calculateDynamicEffortMultiplier(85, "energized", true)).toBe(0.9);
  });

  it("credits weighted completion points with energy multiplier and +15% invisible labor bonus", () => {
    const mentalTask = makeTask({
      id: "t-mental",
      title: "Confirm pediatrician schedule",
      category: "admin_mental_load",
      baseEffortPoints: 20,
      estimatedMinutes: 20,
      isInvisibleLabor: true,
    });
    const pts = calculateWeightedCompletionPoints(
      mentalTask,
      { energyLevel: 25, mood: "tired" },
      maya
    );
    // 20 * 1.8 * 1.15 = 41.4
    expect(pts).toBe(41.4);
  });

  it("protects a low-energy partner (20%) by routing heavy tasks to partner with 60 free minutes", () => {
    const tasks: TaskDTO[] = [
      makeTask({
        id: "heavy-errand",
        title: "Grocery & formula run",
        category: "errands",
        baseEffortPoints: 35,
        estimatedMinutes: 35,
        urgency: "today",
      }),
      makeTask({
        id: "heavy-kitchen",
        title: "Cook dinner & reset kitchen",
        category: "kitchen",
        baseEffortPoints: 30,
        estimatedMinutes: 30,
        urgency: "today",
      }),
      makeTask({
        id: "tiny-note",
        title: "Check diaper stock",
        category: "admin_mental_load",
        baseEffortPoints: 10,
        estimatedMinutes: 10,
        isInvisibleLabor: true,
        urgency: "today",
      }),
    ];

    const result = rebalanceHouseholdTasks({
      members: [maya, alex],
      checkInsByMember: {
        maya: makeCheckIn("maya", {
          energyLevel: 20,
          mood: "tired",
          availableMinutes: 30,
        }),
        alex: makeCheckIn("alex", {
          energyLevel: 80,
          mood: "energized",
          availableMinutes: 90,
        }),
      },
      tasks,
      now: BASE_NOW,
    });

    const errandAssign = result.assignments.find(
      (a) => a.taskId === "heavy-errand"
    );
    const kitchenAssign = result.assignments.find(
      (a) => a.taskId === "heavy-kitchen"
    );

    expect(errandAssign?.assignedToMemberId).toBe("alex");
    expect(kitchenAssign?.assignedToMemberId).toBe("alex");
    expect(errandAssign?.aiRationale).toContain("Maya");
    expect(result.harmonyPulse.status).toBe("gentle_rebalance");
  });

  it("strictly enforces time fit so estimatedMinutes never exceeds availableMinutes", () => {
    const tasks: TaskDTO[] = [
      makeTask({
        id: "long-task",
        title: "Deep clean kitchen & pantry",
        category: "kitchen",
        baseEffortPoints: 35,
        estimatedMinutes: 45,
        urgency: "today",
      }),
    ];

    const result = rebalanceHouseholdTasks({
      members: [maya, alex],
      checkInsByMember: {
        maya: makeCheckIn("maya", { energyLevel: 85, availableMinutes: 15 }),
        alex: makeCheckIn("alex", { energyLevel: 70, availableMinutes: 60 }),
      },
      tasks,
      now: BASE_NOW,
    });

    expect(result.assignments[0].assignedToMemberId).toBe("alex");
  });

  it("handles BOTH partners exhausted by deferring all flexible tasks and surfacing only essential 'now' tasks", () => {
    const tasks: TaskDTO[] = [
      makeTask({
        id: "essential-now",
        title: "Sterilize baby bottles",
        category: "baby_care",
        baseEffortPoints: 18,
        estimatedMinutes: 15,
        urgency: "now",
      }),
      makeTask({
        id: "flex-vacuum",
        title: "Vacuum living room",
        category: "cleaning",
        baseEffortPoints: 25,
        estimatedMinutes: 20,
        urgency: "flexible",
      }),
      makeTask({
        id: "flex-bills",
        title: "Pay utility bills",
        category: "admin_mental_load",
        baseEffortPoints: 15,
        estimatedMinutes: 10,
        urgency: "flexible",
      }),
      makeTask({
        id: "today-laundry",
        title: "Fold laundry basket",
        category: "cleaning",
        baseEffortPoints: 22,
        estimatedMinutes: 20,
        urgency: "today",
      }),
    ];

    const result = rebalanceHouseholdTasks({
      members: [maya, alex],
      checkInsByMember: {
        maya: makeCheckIn("maya", {
          energyLevel: 20,
          mood: "overwhelmed",
          availableMinutes: 15,
        }),
        alex: makeCheckIn("alex", {
          energyLevel: 25,
          mood: "tired",
          availableMinutes: 20,
        }),
      },
      tasks,
      now: BASE_NOW,
    });

    expect(result.allExhaustedMode).toBe(true);
    expect(result.harmonyPulse.status).toBe("rest_mode");

    const essential = result.assignments.find(
      (a) => a.taskId === "essential-now"
    );
    const flexVacuum = result.assignments.find(
      (a) => a.taskId === "flex-vacuum"
    );
    const flexBills = result.assignments.find((a) => a.taskId === "flex-bills");
    const todayLaundry = result.assignments.find(
      (a) => a.taskId === "today-laundry"
    );

    expect(essential?.status).toBe("suggested");
    expect(essential?.assignedToMemberId).not.toBeNull();

    expect(flexVacuum?.status).toBe("deferred");
    expect(flexVacuum?.assignedToMemberId).toBeNull();
    expect(flexBills?.status).toBe("deferred");
    expect(flexBills?.assignedToMemberId).toBeNull();
    expect(todayLaundry?.status).toBe("deferred");
  });

  it("uses rolling 14-day equity to gently shift work to the member who carried less recently", () => {
    const twoDaysAgo = new Date(
      BASE_NOW.getTime() - 2 * 24 * 60 * 60 * 1000
    ).toISOString();

    const neutralMaya: MemberDTO = {
      ...maya,
      skillPreferences: {
        baby_care: 3,
        kitchen: 3,
        cleaning: 3,
        errands: 3,
        admin_mental_load: 3,
      },
    };
    const neutralAlex: MemberDTO = {
      ...alex,
      skillPreferences: {
        baby_care: 3,
        kitchen: 3,
        cleaning: 3,
        errands: 3,
        admin_mental_load: 3,
      },
    };

    const tasks: TaskDTO[] = [
      // Maya carried heavy load over last 14 days
      makeTask({
        id: "hist-1",
        title: "Past heavy load 1",
        status: "completed",
        assignedToMemberId: "maya",
        completedAt: twoDaysAgo,
        actualWeightedPoints: 180,
      }),
      makeTask({
        id: "hist-2",
        title: "Past light load",
        status: "completed",
        assignedToMemberId: "alex",
        completedAt: twoDaysAgo,
        actualWeightedPoints: 30,
      }),
      makeTask({
        id: "new-neutral",
        title: "Wipe kitchen counters",
        category: "kitchen",
        baseEffortPoints: 20,
        estimatedMinutes: 15,
        urgency: "today",
      }),
    ];

    const result = rebalanceHouseholdTasks({
      members: [neutralMaya, neutralAlex],
      checkInsByMember: {
        maya: makeCheckIn("maya", { energyLevel: 70, availableMinutes: 60 }),
        alex: makeCheckIn("alex", { energyLevel: 70, availableMinutes: 60 }),
      },
      tasks,
      now: BASE_NOW,
    });

    const newAssign = result.assignments.find(
      (a) => a.taskId === "new-neutral"
    );
    expect(newAssign?.assignedToMemberId).toBe("alex");
  });

  it("never re-assigns a task back to a member who used the Mercy Button on it", () => {
    const tasks: TaskDTO[] = [
      makeTask({
        id: "passed-task",
        title: "Evening feeding & burping",
        category: "baby_care",
        baseEffortPoints: 25,
        estimatedMinutes: 20,
        urgency: "now",
        passedByMemberIds: ["maya"],
        bonusAppreciation: true,
      }),
    ];

    const result = rebalanceHouseholdTasks({
      members: [maya, alex],
      checkInsByMember: {
        maya: makeCheckIn("maya", { energyLevel: 90, availableMinutes: 60 }),
        alex: makeCheckIn("alex", { energyLevel: 65, availableMinutes: 45 }),
      },
      tasks,
      now: BASE_NOW,
    });

    expect(result.assignments[0].assignedToMemberId).toBe("alex");
    expect(result.assignments[0].aiRationale).toContain("Bonus appreciation");
  });

  it("privately surfaces a Micro-Gratitude nudge ONLY to other members when someone carries >65% over 3 days", () => {
    const oneDayAgo = new Date(
      BASE_NOW.getTime() - 24 * 60 * 60 * 1000
    ).toISOString();

    const tasks: TaskDTO[] = [
      makeTask({
        id: "c1",
        title: "Night feeding",
        category: "baby_care",
        status: "completed",
        assignedToMemberId: "maya",
        completedAt: oneDayAgo,
        actualWeightedPoints: 60,
      }),
      makeTask({
        id: "c2",
        title: "Dishes reset",
        category: "kitchen",
        status: "completed",
        assignedToMemberId: "maya",
        completedAt: oneDayAgo,
        actualWeightedPoints: 40,
      }),
      makeTask({
        id: "c3",
        title: "Trash",
        category: "cleaning",
        status: "completed",
        assignedToMemberId: "alex",
        completedAt: oneDayAgo,
        actualWeightedPoints: 20,
      }),
    ];

    const nudges = computeGratitudeNudges([maya, alex], tasks, BASE_NOW);

    // Maya carried 100/120 = 83% -> Alex gets the private prompt, Maya does NOT
    expect(nudges["maya"]).toBeNull();
    expect(nudges["alex"]).not.toBeNull();
    expect(nudges["alex"]?.targetMemberId).toBe("maya");
    expect(nudges["alex"]?.prompt).toContain("Maya carried extra weight");
    expect(nudges["alex"]?.presets.length).toBeGreaterThanOrEqual(2);
  });

  it("never auto-assigns tasks to offline caregivers (usesApp: false) and surfaces in-person gratitude nudges for them", () => {
    const oneDayAgo = new Date(
      BASE_NOW.getTime() - 24 * 60 * 60 * 1000
    ).toISOString();

    const dad: MemberDTO = {
      id: "dad",
      householdId: "hh-1",
      name: "Dad",
      role: "Grandparent",
      avatarColor: "#8A6E94",
      usesApp: false,
      skillPreferences: {
        baby_care: 4,
        kitchen: 5,
        cleaning: 5,
        errands: 3,
        admin_mental_load: 2,
      },
    };

    const tasks: TaskDTO[] = [
      makeTask({
        id: "dad-log-1",
        title: "Cleaned kitchen & vacuumed floors",
        category: "cleaning",
        status: "completed",
        assignedToMemberId: "dad",
        completedAt: oneDayAgo,
        actualWeightedPoints: 50,
      }),
      makeTask({
        id: "alex-log-1",
        title: "Bottles",
        category: "baby_care",
        status: "completed",
        assignedToMemberId: "alex",
        completedAt: oneDayAgo,
        actualWeightedPoints: 25,
      }),
      makeTask({
        id: "new-vacuum",
        title: "Vacuum downstairs play floor",
        category: "cleaning",
        status: "unassigned",
        estimatedMinutes: 15,
      }),
    ];

    const balanced = rebalanceHouseholdTasks({
      members: [maya, alex, dad],
      checkInsByMember: {
        maya: makeCheckIn("maya", { energyLevel: 70, availableMinutes: 45 }),
        alex: makeCheckIn("alex", { energyLevel: 75, availableMinutes: 60 }),
      },
      tasks,
      now: BASE_NOW,
    });

    // Dad must NOT receive auto-assigned chores
    const vacuumAssign = balanced.assignments.find((a) => a.taskId === "new-vacuum");
    expect(vacuumAssign?.assignedToMemberId).not.toBe("dad");

    // Both Maya & Alex receive an in-person gratitude nudge for Dad
    const nudges = computeGratitudeNudges([maya, alex, dad], tasks, BASE_NOW);
    expect(nudges["maya"]?.targetMemberId).toBe("dad");
    expect(nudges["maya"]?.targetUsesApp).toBe(false);
    expect(nudges["alex"]?.targetMemberId).toBe("dad");
  });

  it("prioritizes one-time financial/return deadlines ahead of routine chores like cleaning the bathroom", () => {
    const bathroom = makeTask({
      id: "clean-bath",
      title: "Clean guest bathroom",
      category: "cleaning",
      estimatedMinutes: 25,
      priority: "low",
      urgency: "flexible",
      dueDate: null,
    });

    const amazonReturn = makeTask({
      id: "amazon-return",
      title: "Return baby carrier to Amazon before refund window closes",
      category: "errands",
      estimatedMinutes: 20,
      priority: "critical",
      urgency: "today",
      dueDate: "2026-12-06", // tomorrow relative to BASE_NOW (2026-12-05)
    });

    // Only 25 minutes available total for Maya (Alex has 0) -> only ONE task can fit!
    const balanced = rebalanceHouseholdTasks({
      members: [maya, alex],
      checkInsByMember: {
        maya: makeCheckIn("maya", { energyLevel: 70, availableMinutes: 25 }),
        alex: makeCheckIn("alex", { energyLevel: 70, availableMinutes: 0 }),
      },
      tasks: [bathroom, amazonReturn],
      now: BASE_NOW,
    });

    const returnAssign = balanced.assignments.find((a) => a.taskId === "amazon-return");
    const bathAssign = balanced.assignments.find((a) => a.taskId === "clean-bath");

    expect(returnAssign?.status).toBe("suggested");
    expect(returnAssign?.assignedToMemberId).toBe("maya");
    expect(bathAssign?.status).toBe("deferred");
    expect(bathAssign?.assignedToMemberId).toBeNull();
  });
});
