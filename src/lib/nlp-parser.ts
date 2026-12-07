import OpenAI from "openai";
import { z } from "zod";
import {
  getTodayDateString,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  TASK_RECURRENCES,
  TASK_URGENCIES,
  TaskCategory,
  TaskPriority,
  TaskRecurrence,
  TaskUrgency,
  TIME_OF_DAY_SLOTS,
  TimeOfDaySlot,
} from "./types";
import { isFinancialOrTimeSensitive } from "./ai-balancer";

export interface ParsedQuickAddTask {
  title: string;
  category: TaskCategory;
  baseEffortPoints: number;
  estimatedMinutes: number;
  isInvisibleLabor: boolean;
  urgency: TaskUrgency;
  priority: TaskPriority;
  dueDate: string | null;
  timeOfDay: TimeOfDaySlot;
  recurrence: TaskRecurrence;
}

const ParsedTaskSchema = z.object({
  tasks: z.array(
    z.object({
      title: z.string().min(2).max(120),
      category: z.enum(TASK_CATEGORIES),
      baseEffortPoints: z.number().int().min(5).max(50),
      estimatedMinutes: z.number().int().min(5).max(120),
      isInvisibleLabor: z.boolean(),
      urgency: z.enum(TASK_URGENCIES),
      priority: z.enum(TASK_PRIORITIES).optional().default("normal"),
      dueDate: z.string().nullable().optional().default(null),
      timeOfDay: z.enum(TIME_OF_DAY_SLOTS).optional().default("anytime"),
      recurrence: z.enum(TASK_RECURRENCES).optional().default("none"),
    })
  ),
});

interface KeywordRule {
  keywords: RegExp;
  category: TaskCategory;
  minutes: number;
  effort: number;
  invisible: boolean;
  urgency?: TaskUrgency;
  prefixAction?: string;
}

const KEYWORD_RULES: KeywordRule[] = [
  {
    keywords: /\b(formula|diaper|wipe|wipes)\b.*\b(out|low|almost|need|buy|order|running)\b|\b(out of|low on|running low on)\b.*\b(formula|diaper|wipe|wipes|milk)\b/i,
    category: "errands",
    minutes: 25,
    effort: 24,
    invisible: true,
    urgency: "now",
  },
  {
    keywords: /\b(bottle|bottles|sterilize|pump|pacifier|feed|feeding|burp|nap|diaper|crib|nursery|baby|bath|pediatrician)\b/i,
    category: "baby_care",
    minutes: 15,
    effort: 20,
    invisible: false,
    urgency: "now",
  },
  {
    keywords: /\b(pay|bill|bills|water bill|electric|rent|mortgage|insurance|schedule|appointment|book|rsvp|renew|budget|tax|plan|inventory|track|check stock|order online|email|call doctor|prescription)\b/i,
    category: "admin_mental_load",
    minutes: 10,
    effort: 16,
    invisible: true,
    urgency: "today",
  },
  {
    keywords: /\b(grocery|groceries|store|target|costco|pharmacy|pickup|pick up|drop off|errand|return|post office|gas|formula)\b/i,
    category: "errands",
    minutes: 30,
    effort: 28,
    invisible: false,
    urgency: "today",
  },
  {
    keywords: /\b(dish|dishes|dishwasher|cook|dinner|lunch|breakfast|meal|kitchen|counter|stove|fridge|snack|coffee|prep)\b/i,
    category: "kitchen",
    minutes: 20,
    effort: 22,
    invisible: false,
    urgency: "today",
  },
  {
    keywords: /\b(laundry|fold|vacuum|sweep|mop|trash|garbage|recycling|clean|wipe|tidy|bathroom|sheets|bed|toys|floor)\b/i,
    category: "cleaning",
    minutes: 20,
    effort: 22,
    invisible: false,
    urgency: "flexible",
  },
];

function cleanClause(raw: string): string {
  let text = raw
    .trim()
    .replace(/^[\s,.;:!?-]+|[\s,.;:!?-]+$/g, "")
    .replace(/^(and|also|plus|then|oh and|we also|i also)\s+/i, "")
    .replace(/^(we['’]re|we are|i['’]m|i am)\s+(almost\s+)?(out of|low on|running low on)\s+/i, "Restock ")
    .replace(/^(we\s+)?(need to|have to|gotta|should|must|remember to|don['’]t forget to)\s+/i, "")
    .replace(/^(please\s+)/i, "")
    .trim();

  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Deterministic natural-language brain-dump parser.
 * Splits messy thoughts like:
 *   "We're almost out of formula, need to wash bottles, and pay the water bill"
 * into structured tasks with effort, minutes, category, urgency, and invisible-labor tags.
 */
export function parseQuickAddDeterministic(input: string): ParsedQuickAddTask[] {
  const normalized = input.trim();
  if (!normalized) return [];

  // Split by commas, semicolons, newlines, " and ", " & ", " plus ", " also "
  // while keeping phrases like "wash and sterilize" or "mac and cheese" intact when short.
  const rawSegments = normalized
    .replace(/\n+/g, ", ")
    .split(/(?:,\s*(?:and\s+)?|;\s*|\s+(?:and then|also|plus)\s+|\s+and\s+(?=(?:need to|have to|pay|wash|clean|buy|pick up|order|schedule|call|check|fold|cook|make|empty|take out|restock|get|grab|book|do|run|start|wipe|vacuum)))/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const tasks: ParsedQuickAddTask[] = [];

  for (const segment of rawSegments) {
    const cleaned = cleanClause(segment);
    if (!cleaned || cleaned.length < 3) continue;

    const lower = segment.toLowerCase();
    const matchedRule = KEYWORD_RULES.find((rule) => rule.keywords.test(lower));

    let category: TaskCategory = matchedRule?.category ?? "admin_mental_load";
    let estimatedMinutes = matchedRule?.minutes ?? 15;
    let baseEffortPoints = matchedRule?.effort ?? 15;
    let isInvisibleLabor = matchedRule?.invisible ?? false;
    let urgency: TaskUrgency = matchedRule?.urgency ?? "today";

    // Explicit invisible labor indicators
    if (
      /\b(track|plan|schedule|pay|bill|appointment|inventory|out of|almost out|low on|remember|order|coordinate|confirm|refill)\b/i.test(
        lower
      )
    ) {
      isInvisibleLabor = true;
    }

    // Special case: "out of formula" -> errands + invisible mental load tracking
    if (/\b(out of|low on|almost out)\b/i.test(lower)) {
      if (/\b(formula|diaper|wipe|milk|grocer|bread|egg|coffee)\b/i.test(lower)) {
        category = "errands";
        estimatedMinutes = 25;
        baseEffortPoints = 24;
        urgency = "now";
        isInvisibleLabor = true;
      }
    }

    // Urgency overrides from natural phrasing
    if (/\b(urgent|asap|right now|now|immediately|tonight|almost out|out of)\b/i.test(lower)) {
      urgency = "now";
    } else if (/\b(whenever|this week|sometime|eventually|no rush|weekend)\b/i.test(lower)) {
      urgency = "flexible";
    }

    // Explicit minute hint e.g. "(10 min)" or "30 mins"
    const minMatch = lower.match(/\b(\d{1,3})\s*(?:min|mins|minute|minutes|m)\b/);
    if (minMatch) {
      const parsedMin = parseInt(minMatch[1], 10);
      if (parsedMin >= 5 && parsedMin <= 120) {
        estimatedMinutes = parsedMin;
        baseEffortPoints = Math.min(50, Math.max(8, Math.round(parsedMin * 0.9)));
      }
    }

    // Priority, due date, time-of-day, and daily recurrence inference
    let priority: TaskPriority = "normal";
    if (isFinancialOrTimeSensitive(segment) || /\b(critical|asap|must do)\b/i.test(lower)) {
      priority = "critical";
    } else if (urgency === "now" || /\b(important|high priority)\b/i.test(lower)) {
      priority = "high";
    } else if (urgency === "flexible" || /\b(bathroom|whenever|sometime|eventually)\b/i.test(lower)) {
      priority = "low";
    }

    let dueDate: string | null = null;
    const now = new Date();
    if (/\b(today|tonight)\b/i.test(lower)) {
      dueDate = getTodayDateString(now);
    } else if (/\btomorrow\b/i.test(lower)) {
      dueDate = getTodayDateString(new Date(now.getTime() + 24 * 60 * 60 * 1000));
    }

    let timeOfDay: TimeOfDaySlot = "anytime";
    if (/\b(morning|breakfast|chai|tea|7am|8am|9am)\b/i.test(lower)) {
      timeOfDay = "morning";
    } else if (/\b(afternoon|midday|lunch)\b/i.test(lower)) {
      timeOfDay = "midday";
    } else if (/\b(evening|night|tonight|bedtime|dinner|10pm)\b/i.test(lower)) {
      timeOfDay = "evening";
    }

    let recurrence: TaskRecurrence = "none";
    if (/\b(daily|every day|everyday|every morning|every night)\b/i.test(lower)) {
      recurrence = "daily";
    } else if (/\b(weekly|every week)\b/i.test(lower)) {
      recurrence = "weekly";
    } else if (/\b(monthly|every month)\b/i.test(lower)) {
      recurrence = "monthly";
    }

    tasks.push({
      title: cleaned,
      category,
      baseEffortPoints,
      estimatedMinutes,
      isInvisibleLabor,
      urgency,
      priority,
      dueDate,
      timeOfDay,
      recurrence,
    });
  }

  return tasks;
}

/**
 * Parses messy natural-language brain-dump text into structured tasks.
 * Uses OpenAI structured JSON output when OPENAI_API_KEY is configured,
 * and seamlessly falls back to `parseQuickAddDeterministic`.
 */
export async function parseQuickAddText(
  input: string
): Promise<{ tasks: ParsedQuickAddTask[]; usedAI: boolean }> {
  const trimmed = input.trim();
  if (!trimmed) return { tasks: [], usedAI: false };

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return { tasks: parseQuickAddDeterministic(trimmed), usedAI: false };
  }

  try {
    const client = new OpenAI({ apiKey });
    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You parse messy household brain-dump thoughts into clean, actionable tasks for KinFlow.
Split compound sentences into separate tasks.
For each task return:
- title: clear, concise action phrase
- category: one of "baby_care" | "kitchen" | "cleaning" | "errands" | "admin_mental_load"
- baseEffortPoints: integer 5-50 reflecting physical + mental friction
- estimatedMinutes: integer 5-90
- isInvisibleLabor: true for planning, inventory tracking, bills, scheduling, remembering, or restocking notices
- urgency: "now" | "today" | "flexible"

Return strict JSON: { "tasks": [ ... ] }`,
        },
        {
          role: "user",
          content: trimmed,
        },
      ],
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      return { tasks: parseQuickAddDeterministic(trimmed), usedAI: false };
    }

    const validated = ParsedTaskSchema.safeParse(JSON.parse(content));
    if (!validated.success || validated.data.tasks.length === 0) {
      return { tasks: parseQuickAddDeterministic(trimmed), usedAI: false };
    }

    return { tasks: validated.data.tasks, usedAI: true };
  } catch {
    return { tasks: parseQuickAddDeterministic(trimmed), usedAI: false };
  }
}
