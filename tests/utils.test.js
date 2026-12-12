import { describe, expect, it } from "vitest";

import {
  buildPairSchedule,
  buildSetupSchedule,
  normalizeWord,
  scoreRecall,
  summarizePairs
} from "../src/utils.ts";

const loci = ["家门", "玄关", "鞋柜", "衣帽架"];
const items = [
  { word: "ladybug", animacy: "animate" },
  { word: "grandfather", animacy: "animate" },
  { word: "waterfall", animacy: "inanimate" },
  { word: "leopard", animacy: "animate" }
];

describe("H000118 Method-of-Loci logic", () => {
  it("builds fixed setup and item schedules with aligned pair ids", () => {
    const setup = buildSetupSchedule(loci, 4);
    const encoding = buildPairSchedule("encoding", loci, items, 4);
    expect(setup.map((trial) => trial.pair_id)).toEqual(encoding.map((trial) => trial.pair_id));
    expect(encoding.map((trial) => trial.word)).toEqual(["ladybug", "grandfather", "waterfall", "leopard"]);
  });

  it("uses normalized exact-match strict scoring", () => {
    expect(normalizeWord(" Lady-bug! ")).toBe("ladybug");
    expect(scoreRecall("Lady-bug", "ladybug", items.map((item) => item.word), [])).toMatchObject({
      strict_correct: true,
      recognized_serial_position: 1,
      serial_order_correct: true,
      response_category: "correct_locus"
    });
  });

  it("separates sequence order from strict locus matching and rejects duplicates", () => {
    const prior = [{
      stage: "retrieval",
      recall_response: "ladybug",
      recognized_serial_position: 1,
      duplicate_response: false
    }];
    expect(scoreRecall("waterfall", "grandfather", items.map((item) => item.word), prior)).toMatchObject({
      strict_correct: false,
      recognized_serial_position: 3,
      serial_order_correct: true,
      response_category: "known_item_wrong_locus"
    });
    expect(scoreRecall("ladybug", "grandfather", items.map((item) => item.word), prior)).toMatchObject({
      duplicate_response: true,
      serial_order_correct: false,
      response_category: "duplicate"
    });
  });

  it("summarizes retrieval rows only", () => {
    const summary = summarizePairs([
      { stage: "locus_setup", pair_id: "pair_01" },
      { stage: "retrieval", strict_correct: true, serial_order_correct: true, response_category: "correct_locus", association_completed: true },
      { stage: "retrieval", strict_correct: false, serial_order_correct: false, response_category: "omission", association_completed: false }
    ]);
    expect(summary).toMatchObject({
      n_pairs: 2,
      strict_recall_count: 1,
      serial_order_count: 1,
      omissions: 1,
      association_reports_completed: 1
    });
  });
});

it("ignores unsubmitted drafts when scoring current and later retrievals", () => {
  const targets = items.map(item => item.word);
  const result = scoreRecall("ladybug", "ladybug", targets, [], true);
  expect(result).toMatchObject({ strict_correct: false, response_category: "omission",
    serial_order_correct: false, recognized_serial_position: null });
  const later = scoreRecall("ladybug", "grandfather", targets, [
    { ...result, stage: "retrieval", recall_response: "ladybug", recall_timeout: true }
  ]);
  expect(later).toMatchObject({ duplicate_response: false, serial_order_correct: true });
});
