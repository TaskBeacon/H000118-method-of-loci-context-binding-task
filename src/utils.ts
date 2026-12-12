import type { ReducedTrialRow, TaskSettings } from "psyflow-web";

export type SettingsView = TaskSettings & Record<string, unknown>;

export interface ItemSpec {
  word: string;
  animacy: string;
}

export interface TrialSpec {
  stage: "locus_setup" | "encoding" | "retrieval";
  condition_id: "method_of_loci";
  pair_id: string;
  serial_position: number;
  total_pairs: number;
  locus: string;
  word: string;
  animacy: string;
}

export interface PairSummary {
  n_pairs: number;
  strict_recall_count: number;
  strict_recall_rate: number;
  serial_order_count: number;
  serial_order_rate: number;
  omissions: number;
  intrusions: number;
  duplicates: number;
  association_reports_completed: number;
}

function requireCount(count: number, available: number, label: string): void {
  if (!Number.isInteger(count) || count < 1 || count > available) {
    throw new Error(`loci_count must be between 1 and ${available} for ${label}`);
  }
}

export function parseLoci(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error("suggested_loci must be a list");
  const loci = value.map((item) => String(item).trim());
  if (loci.some((item) => !item)) throw new Error("suggested_loci cannot contain empty values");
  return loci;
}

export function parseItems(value: unknown): ItemSpec[] {
  if (!Array.isArray(value)) throw new Error("items must be a list");
  return value.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`items[${index}] must be a mapping`);
    }
    const source = entry as Record<string, unknown>;
    const word = normalizeWord(source.word);
    const animacy = String(source.animacy ?? "").trim();
    if (!word || !["animate", "inanimate"].includes(animacy)) {
      throw new Error(`items[${index}] has an invalid word or animacy label`);
    }
    return { word, animacy };
  });
}

export function buildSetupSchedule(suggestedLoci: string[], count: number): TrialSpec[] {
  requireCount(count, suggestedLoci.length, "locus setup");
  return suggestedLoci.slice(0, count).map((locus, index) => ({
    stage: "locus_setup",
    condition_id: "method_of_loci",
    pair_id: `pair_${String(index + 1).padStart(2, "0")}`,
    serial_position: index + 1,
    total_pairs: count,
    locus,
    word: "",
    animacy: ""
  }));
}

export function buildPairSchedule(
  stage: "encoding" | "retrieval",
  suggestedLoci: string[],
  items: ItemSpec[],
  count: number
): TrialSpec[] {
  requireCount(count, Math.min(suggestedLoci.length, items.length), stage);
  return Array.from({ length: count }, (_, index) => ({
    stage,
    condition_id: "method_of_loci",
    pair_id: `pair_${String(index + 1).padStart(2, "0")}`,
    serial_position: index + 1,
    total_pairs: count,
    locus: suggestedLoci[index],
    word: items[index].word,
    animacy: items[index].animacy
  }));
}

export function formatLocusColumns(loci: string[]): { left_loci: string; right_loci: string } {
  const midpoint = Math.ceil(loci.length / 2);
  const format = (values: string[], offset: number) => values
    .map((locus, index) => `${String(offset + index + 1).padStart(2, "0")}. ${locus}`)
    .join("\n");
  return {
    left_loci: format(loci.slice(0, midpoint), 0),
    right_loci: format(loci.slice(midpoint), midpoint)
  };
}

export function normalizeWord(value: unknown): string {
  return String(value ?? "").trim().toLowerCase().replace(/[^a-z]/gu, "");
}

export function recallIsCorrect(response: unknown, target: string): boolean {
  const normalized = normalizeWord(response);
  return normalized.length > 0 && normalized === normalizeWord(target);
}

export function resolveLocus(
  rows: ReducedTrialRow[],
  pairId: string,
  fallback: string
): string {
  const row = [...rows].reverse().find((candidate) =>
    candidate.stage === "locus_setup" && candidate.pair_id === pairId
  );
  const locus = String(row?.locus_text ?? "").trim();
  return locus || fallback;
}

export function selectedLoci(
  rows: ReducedTrialRow[],
  specs: TrialSpec[]
): string[] {
  return specs.map((spec) => resolveLocus(rows, spec.pair_id, spec.locus));
}

export function scoreRecall(
  response: unknown,
  target: string,
  targetWords: string[],
  priorRows: ReducedTrialRow[],
  timedOut = false
) {
  const normalized = timedOut ? "" : normalizeWord(response);
  const normalizedTargets = targetWords.map(normalizeWord);
  const foundIndex = normalized ? normalizedTargets.indexOf(normalized) : -1;
  const recognizedPosition = foundIndex >= 0 ? foundIndex + 1 : null;
  const retrievalRows = priorRows.filter((row) => row.stage === "retrieval" && row.recall_timeout !== true);
  const duplicate = Boolean(normalized && retrievalRows.some(
    (row) => normalizeWord(row.recall_response) === normalized
  ));
  const recognizedPrior = retrievalRows.filter((row) =>
    typeof row.recognized_serial_position === "number" && row.duplicate_response !== true
  );
  const previousPosition = recognizedPrior.length
    ? Number(recognizedPrior.at(-1)?.recognized_serial_position)
    : null;
  const serialOrderCorrect = recognizedPosition !== null && !duplicate && (
    previousPosition === null || recognizedPosition > previousPosition
  );
  const strictCorrect = recallIsCorrect(normalized, target);
  let responseCategory = "known_item_wrong_locus";
  if (!normalized) responseCategory = "omission";
  else if (duplicate) responseCategory = "duplicate";
  else if (recognizedPosition === null) responseCategory = "intrusion";
  else if (strictCorrect) responseCategory = "correct_locus";
  return {
    normalized_response: normalized,
    strict_correct: strictCorrect,
    recognized_serial_position: recognizedPosition,
    duplicate_response: duplicate,
    serial_order_correct: serialOrderCorrect,
    response_category: responseCategory
  };
}

export function summarizePairs(rows: ReducedTrialRow[]): PairSummary {
  const pairs = rows.filter((row) => row.stage === "retrieval");
  const total = pairs.length;
  const strictCount = pairs.filter((row) => row.strict_correct === true).length;
  const orderedCount = pairs.filter((row) => row.serial_order_correct === true).length;
  return {
    n_pairs: total,
    strict_recall_count: strictCount,
    strict_recall_rate: total ? strictCount / total : 0,
    serial_order_count: orderedCount,
    serial_order_rate: total ? orderedCount / total : 0,
    omissions: pairs.filter((row) => row.response_category === "omission").length,
    intrusions: pairs.filter((row) => row.response_category === "intrusion").length,
    duplicates: pairs.filter((row) => row.response_category === "duplicate").length,
    association_reports_completed: pairs.filter((row) => row.association_completed === true).length
  };
}
