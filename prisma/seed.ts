import { PrismaClient } from "@prisma/client";
import { getTemplateById } from "../src/lib/templates";
import { getTodayDateString } from "../src/lib/types";
import { rebalanceHouseholdTasks } from "../src/lib/ai-balancer";
import { PrismaKinFlowRepository } from "../src/lib/storage/prisma-repository";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding KinFlow database...");

  // Clear existing data cleanly
  await prisma.gratitudePing.deleteMany();
  await prisma.task.deleteMany();
  await prisma.dailyCheckIn.deleteMany();
  await prisma.member.deleteMany();
  await prisma.household.deleteMany();

  const template = getTemplateById("newborn");
  const today = getTodayDateString();
  const now = new Date();

  const household = await prisma.household.create({
    data: {
      name: "The Rivera-Chen Home",
      template: template.id,
      fairnessWindowDays: 14,
    },
  });

  const maya = await prisma.member.create({
    data: {
      householdId: household.id,
      name: "Maya",
      role: "Partner",
      avatarColor: "#6B8E78",
      skillPreferences: JSON.stringify({
        baby_care: 5,
        kitchen: 3,
        cleaning: 2,
        errands: 3,
        admin_mental_load: 4,
      }),
    },
  });

  const alex = await prisma.member.create({
    data: {
      householdId: household.id,
      name: "Alex",
      role: "Partner",
      avatarColor: "#C47457",
      skillPreferences: JSON.stringify({
        baby_care: 4,
        kitchen: 5,
        cleaning: 4,
        errands: 5,
        admin_mental_load: 2,
      }),
    },
  });

  const nana = await prisma.member.create({
    data: {
      householdId: household.id,
      name: "Nana Lin",
      role: "Grandparent",
      avatarColor: "#8A6E94",
      skillPreferences: JSON.stringify({
        baby_care: 5,
        kitchen: 5,
        cleaning: 2,
        errands: 1,
        admin_mental_load: 3,
      }),
    },
  });

  // Today's check-ins: Maya is running slightly tired after early wake-ups, Alex is energized with 60 mins, Nana Lin is steady with 45 mins
  await prisma.dailyCheckIn.createMany({
    data: [
      {
        memberId: maya.id,
        date: today,
        energyLevel: 42,
        mood: "tired",
        availableMinutes: 30,
        notes: "Up twice for 3am feedings, best with quick calm tasks",
      },
      {
        memberId: alex.id,
        date: today,
        energyLevel: 82,
        mood: "energized",
        availableMinutes: 60,
        notes: "Free after 5pm to take dinner, errands, or dishes",
      },
      {
        memberId: nana.id,
        date: today,
        energyLevel: 68,
        mood: "steady",
        availableMinutes: 45,
        notes: "Happy to help with baby soothing or kitchen prep",
      },
    ],
  });

  // Seed 14-day completed history so rolling equity and 3-day Micro-Gratitude nudge work right out of the box.
  // Maya carried >65% over the last 3 days (baby care & kitchen), so Alex & Nana Lin see a warm private gratitude nudge!
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000);

  const historicalCompleted = [
    {
      title: "3am feeding & soothing shift",
      category: "baby_care",
      baseEffortPoints: 32,
      estimatedMinutes: 30,
      isInvisibleLabor: false,
      urgency: "now",
      assignedToMemberId: maya.id,
      completedAt: hoursAgo(12),
      actualWeightedPoints: 57.6,
    },
    {
      title: "Sterilize breast pump & bottle set",
      category: "baby_care",
      baseEffortPoints: 22,
      estimatedMinutes: 20,
      isInvisibleLabor: false,
      urgency: "today",
      assignedToMemberId: maya.id,
      completedAt: hoursAgo(26),
      actualWeightedPoints: 35.0,
    },
    {
      title: "Meal prep lunches & wash bottles",
      category: "kitchen",
      baseEffortPoints: 28,
      estimatedMinutes: 25,
      isInvisibleLabor: false,
      urgency: "today",
      assignedToMemberId: maya.id,
      completedAt: hoursAgo(38),
      actualWeightedPoints: 36.4,
    },
    {
      title: "Track immunization schedule & pediatric portal notes",
      category: "admin_mental_load",
      baseEffortPoints: 18,
      estimatedMinutes: 15,
      isInvisibleLabor: true,
      urgency: "today",
      assignedToMemberId: maya.id,
      completedAt: hoursAgo(50),
      actualWeightedPoints: 24.8,
    },
    {
      title: "Take out trash & diaper pail",
      category: "cleaning",
      baseEffortPoints: 14,
      estimatedMinutes: 10,
      isInvisibleLabor: false,
      urgency: "today",
      assignedToMemberId: alex.id,
      completedAt: hoursAgo(20),
      actualWeightedPoints: 14.0,
    },
    {
      title: "Evening herbal tea & kitchen wipe-down",
      category: "kitchen",
      baseEffortPoints: 15,
      estimatedMinutes: 15,
      isInvisibleLabor: false,
      urgency: "today",
      assignedToMemberId: nana.id,
      completedAt: hoursAgo(30),
      actualWeightedPoints: 15.0,
    },
    // Earlier in the 14-day window (5-9 days ago) — balanced history
    {
      title: "Weekly Costco bulk diaper & grocery haul",
      category: "errands",
      baseEffortPoints: 40,
      estimatedMinutes: 50,
      isInvisibleLabor: false,
      urgency: "today",
      assignedToMemberId: alex.id,
      completedAt: hoursAgo(130),
      actualWeightedPoints: 40.0,
    },
    {
      title: "Batch cook postpartum soup & stew",
      category: "kitchen",
      baseEffortPoints: 36,
      estimatedMinutes: 45,
      isInvisibleLabor: false,
      urgency: "today",
      assignedToMemberId: nana.id,
      completedAt: hoursAgo(150),
      actualWeightedPoints: 36.0,
    },
    {
      title: "Assemble stroller & organize nursery closet",
      category: "cleaning",
      baseEffortPoints: 35,
      estimatedMinutes: 40,
      isInvisibleLabor: false,
      urgency: "flexible",
      assignedToMemberId: alex.id,
      completedAt: hoursAgo(200),
      actualWeightedPoints: 35.0,
    },
  ];

  for (const h of historicalCompleted) {
    await prisma.task.create({
      data: {
        householdId: household.id,
        title: h.title,
        category: h.category,
        baseEffortPoints: h.baseEffortPoints,
        estimatedMinutes: h.estimatedMinutes,
        isInvisibleLabor: h.isInvisibleLabor,
        urgency: h.urgency,
        status: "completed",
        assignedToMemberId: h.assignedToMemberId,
        completedAt: h.completedAt,
        actualWeightedPoints: h.actualWeightedPoints,
      },
    });
  }

  // Create active starter tasks from the Newborn template
  for (const t of template.tasks) {
    await prisma.task.create({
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
  }

  // Initial warm gratitude pings
  await prisma.gratitudePing.createMany({
    data: [
      {
        householdId: household.id,
        fromMemberId: maya.id,
        toMemberId: nana.id,
        message: "That homemade soup saved us after a sleepless night 🍲💛",
        createdAt: hoursAgo(18),
      },
      {
        householdId: household.id,
        fromMemberId: alex.id,
        toMemberId: maya.id,
        message: "Thank you for staying so calm through the early morning feeds ✨",
        createdAt: hoursAgo(6),
      },
    ],
  });

  // Run initial AI rebalancing pass so the dashboard loads with warm rationales ready
  const repo = new PrismaKinFlowRepository();
  const members = await repo.getMembers(household.id);
  const checkIns = await repo.getCheckInsForDate(household.id, today);
  const checkInsByMember = Object.fromEntries(
    checkIns.map((c) => [c.memberId, c])
  );
  const tasks = await repo.getTasks(household.id);

  const balanced = rebalanceHouseholdTasks({
    members,
    checkInsByMember,
    tasks,
    fairnessWindowDays: household.fairnessWindowDays,
    now,
  });

  await repo.bulkUpdateTaskAssignments(balanced.assignments);

  console.log(
    `Seeded "${household.name}" with ${members.length} members and ${tasks.length} tasks.`
  );
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
