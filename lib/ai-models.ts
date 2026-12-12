export type AiModelCost = "low" | "mid" | "high";

export const AI_MODELS = [
  {
    id: "gpt-4o-mini",
    label: "gpt-4o-mini",
    cost: "low" as const,
    costLabel: "$ low",
    blurb:
      "Fast and cheap. Best default for everyday questions about orders and lists.",
    goodFor: "Quick lookups, counts, unpaid invoices, status checks",
  },
  {
    id: "gpt-4.1-mini",
    label: "gpt-4.1-mini",
    cost: "low" as const,
    costLabel: "$ low",
    blurb:
      "Newer mini model. Still inexpensive, a bit sharper on instructions.",
    goodFor: "Same day-to-day ops questions, slightly better following",
  },
  {
    id: "o4-mini",
    label: "o4-mini",
    cost: "mid" as const,
    costLabel: "$$ mid",
    blurb:
      "Reasoning-focused mini. Slower/pricier than 4o-mini, better at multi-step thinking.",
    goodFor:
      "Comparing options, explaining tradeoffs, trickier “what should we do” asks",
  },
  {
    id: "gpt-4o",
    label: "gpt-4o",
    cost: "mid" as const,
    costLabel: "$$ mid",
    blurb: "Stronger general model. More capable, costs more than the minis.",
    goodFor: "Nuanced answers, messier questions, longer context in the thread",
  },
  {
    id: "gpt-4.1",
    label: "gpt-4.1",
    cost: "high" as const,
    costLabel: "$$$ high",
    blurb:
      "Top general quality in this list. Use when accuracy matters more than price.",
    goodFor: "Harder analysis, careful wording, when minis feel wrong",
  },
] as const;

export type AiModelId = (typeof AI_MODELS)[number]["id"];

export const DEFAULT_AI_MODEL: AiModelId = "gpt-4o-mini";

/** Categories taxonomy advice — sharper mini, still low cost. */
export const CATEGORIES_AI_MODEL: AiModelId = "gpt-4.1-mini";

const ALLOWED = new Set<string>(AI_MODELS.map((m) => m.id));

export function resolveAiModel(input: unknown): AiModelId {
  if (typeof input === "string" && ALLOWED.has(input)) {
    return input as AiModelId;
  }
  const fromEnv = process.env.OPENAI_MODEL?.trim();
  if (fromEnv && ALLOWED.has(fromEnv)) {
    return fromEnv as AiModelId;
  }
  return DEFAULT_AI_MODEL;
}

export function getAiModel(id: AiModelId) {
  return AI_MODELS.find((m) => m.id === id) ?? AI_MODELS[0];
}
