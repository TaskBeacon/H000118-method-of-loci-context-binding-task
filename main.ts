import {
  StimBank,
  SubInfo,
  TaskSettings,
  TrialBuilder,
  mountTaskApp,
  parsePsyflowConfig,
  reset_trial_counter,
  next_trial_id,
  set_trial_context,
  type CompiledTrial,
  type ReducedTrialRow
} from "psyflow-web";

import { runTrial } from "./src/run_trial";
import {
  buildPairSchedule,
  buildSetupSchedule,
  formatLocusColumns,
  parseItems,
  parseLoci,
  selectedLoci,
  summarizePairs,
  type SettingsView,
  type TrialSpec
} from "./src/utils";

const TASK_ID = "H000118-method-of-loci-context-binding-task";

async function loadConfig() {
  const response = await fetch(new URL("./config/config.yaml", import.meta.url));
  if (!response.ok) throw new Error(`Failed to load config: ${response.status} ${response.statusText}`);
  return parsePsyflowConfig(await response.text(), import.meta.url);
}

function triggerMap(settings: SettingsView): Record<string, number> {
  const raw = settings.triggers as Record<string, unknown>;
  return ((raw?.map && typeof raw.map === "object") ? raw.map : raw) as Record<string, number>;
}

function markerTrial(id: string, trigger: number | null, index: number): CompiledTrial {
  const trial = new TrialBuilder({ trial_id: id, block_id: id, trial_index: index, condition: id });
  const unit = trial.unit(id);
  set_trial_context(unit, {
    trial_id: id,
    phase: id,
    deadline_s: 0,
    valid_keys: [],
    block_id: id,
    condition_id: id,
    task_factors: { stage: id },
    stim_id: null
  });
  unit.show({ duration: 0, onset_trigger: trigger });
  trial.excludeFromReduced();
  return trial.build();
}

function waitScreen(
  stimBank: StimBank,
  id: string,
  stimId: string,
  index: number,
  values?: Record<string, unknown> | ((rows: ReducedTrialRow[]) => Record<string, unknown>),
  onsetTrigger: number | null = null
): CompiledTrial {
  const trial = new TrialBuilder({ trial_id: id, block_id: id, trial_index: index, condition: id });
  const unit = trial.unit(id).addStim(
    values
      ? (_snapshot, runtime) => stimBank.get_and_format(
          stimId,
          typeof values === "function" ? values(runtime.getReducedRows()) : values
        )
      : stimBank.get(stimId)
  );
  set_trial_context(unit, {
    trial_id: id,
    phase: id,
    deadline_s: null,
    valid_keys: ["space"],
    block_id: id,
    condition_id: id,
    task_factors: { stage: id },
    stim_id: stimId
  });
  unit.waitAndContinue({ keys: ["space"], onset_trigger: onsetTrigger });
  trial.excludeFromReduced();
  return trial.build();
}

function compileSpec(
  spec: TrialSpec,
  settings: SettingsView,
  stimBank: StimBank,
  blockId: string,
  blockIdx: number,
  trialIndex: number,
  targetWords: string[]
): CompiledTrial {
  const trial = new TrialBuilder({
    trial_id: next_trial_id(),
    block_id: blockId,
    trial_index: trialIndex,
    condition: spec.condition_id
  });
  runTrial(trial, spec, {
    settings,
    stimBank,
    block_id: blockId,
    block_idx: blockIdx,
    target_words: targetWords
  });
  if (spec.stage === "encoding") trial.excludeFromReduced();
  return trial.build();
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function summaryValues(rows: ReducedTrialRow[]) {
  const summary = summarizePairs(rows);
  return {
    strict_count: summary.strict_recall_count,
    ordered_count: summary.serial_order_count,
    total: summary.n_pairs,
    strict_rate: percent(summary.strict_recall_rate),
    ordered_rate: percent(summary.serial_order_rate)
  };
}

export function buildTrials(source: SettingsView, stimBank: StimBank): CompiledTrial[] {
  const demo = source.preview_mode === "demo";
  const expected = {total_blocks: 3, total_trials: 60, loci_count: 20, overall_seed: 112119,
    continue_key: "space", submit_key: "return", encoding_word_duration_s: 12,
    encoding_fixation_duration_s: 1, setup_response_window_s: 60, recall_response_window_s: 60,
    association_response_window_s: 60};
  if (Object.entries(expected).some(([key, value]) => source[key] !== value)) {
    throw new Error("Unexpected method of loci research settings");
  }
  const settings = Object.assign(Object.create(Object.getPrototypeOf(source)), source, demo ? {
    total_trials: 12, loci_count: 4, trial_per_block: 4, trials_per_block: 4,
    encoding_word_duration_s: 1, encoding_fixation_duration_s: 0.25,
    setup_response_window_s: 5, recall_response_window_s: 5, association_response_window_s: 5
  } : {}) as SettingsView;
  settings.block_seed = [112119, 113128, 114137];
  reset_trial_counter();
  const triggers = triggerMap(settings);
  const count = Number(settings.loci_count);
  const loci = parseLoci(settings.suggested_loci);
  const items = parseItems(settings.items);
  if (loci.length !== 20 || new Set(loci).size !== 20 || items.length !== 20 ||
      new Set(items.map(item => item.word)).size !== 20) throw new Error("Expected distinct loci and words");
  const setup = buildSetupSchedule(loci, count);
  const encoding = buildPairSchedule("encoding", loci, items, count);
  const retrieval = buildPairSchedule("retrieval", loci, items, count);
  const targetWords = items.slice(0, count).map((item) => item.word);
  const trials: CompiledTrial[] = [];
  let index = 0;

  trials.push(
    markerTrial("experiment_start", triggers.exp_onset, index++),
    waitScreen(stimBank, "instruction_overview", "instruction_overview", index++),
    waitScreen(stimBank, "instruction_locus_setup", "instruction_locus_setup", index++, { count }),
    markerTrial("locus_setup_start", triggers.block_onset, index++)
  );
  setup.forEach((spec) => trials.push(
    compileSpec(spec, settings, stimBank, "locus_setup", 0, index++, targetWords)
  ));
  trials.push(markerTrial("locus_setup_end", triggers.block_end, index++));
  {
    const trial = new TrialBuilder({
      trial_id: "route_review",
      block_id: "route_review",
      trial_index: index++,
      condition: "method_of_loci"
    });
    const unit = trial.unit("route_review").addStim(
      stimBank.get("route_review_heading"),
      (_snapshot, runtime) => stimBank.get_and_format("route_review_left",
        formatLocusColumns(selectedLoci(runtime.getReducedRows(), setup))),
      (_snapshot, runtime) => stimBank.get_and_format("route_review_right",
        formatLocusColumns(selectedLoci(runtime.getReducedRows(), setup))),
      stimBank.get("route_review_hint")
    );
    set_trial_context(unit, {
      trial_id: "route_review",
      phase: "route_review",
      deadline_s: null,
      valid_keys: ["space"],
      block_id: "route_review",
      condition_id: "method_of_loci",
      task_factors: { stage: "route_review", loci_count: count },
      stim_id: "route_review_heading+route_review_left+route_review_right+route_review_hint"
    });
    unit.waitAndContinue({ keys: ["space"] });
    trial.excludeFromReduced();
    trials.push(trial.build());
  }

  trials.push(
    waitScreen(stimBank, "instruction_encoding", "instruction_encoding", index++, { count, word_seconds: settings.encoding_word_duration_s, fixation_seconds: settings.encoding_fixation_duration_s }),
    markerTrial("encoding_start", triggers.block_onset, index++)
  );
  encoding.forEach((spec) => trials.push(
    compileSpec(spec, settings, stimBank, "encoding", 1, index++, targetWords)
  ));
  trials.push(
    markerTrial("encoding_end", triggers.block_end, index++),
    waitScreen(stimBank, "instruction_retrieval", "instruction_retrieval", index++, { count, response_limit: settings.recall_response_window_s }),
    markerTrial("retrieval_start", triggers.block_onset, index++)
  );
  retrieval.forEach((spec) => trials.push(
    compileSpec(spec, settings, stimBank, "retrieval", 2, index++, targetWords)
  ));
  trials.push(
    markerTrial("retrieval_end", triggers.block_end, index++),
    waitScreen(stimBank, "summary", "summary", index++, summaryValues, triggers.summary_onset),
    markerTrial("experiment_end", triggers.exp_end, index++)
  );
  return trials;
}

export async function main(root: HTMLElement) {
  const parsed = await loadConfig();
  const settings = TaskSettings.from_dict(parsed.task_config) as SettingsView;
  settings.triggers = parsed.trigger_config as Record<string, number>;
  const stimBank = new StimBank(parsed.stim_config);
  return mountTaskApp({
    root,
    task_id: TASK_ID,
    task_name: "Method-of-Loci Context Binding Task",
    task_description: "Browser companion for canonical T000118, preserving editable familiar loci, 20 source-released words, 12 s imagery encoding, 1 s fixation, ordered typed retrieval, and strict plus serial-order scoring.",
    settings,
    subInfo: new SubInfo(parsed.subform_config),
    stimBank,
    buildTrials: () => buildTrials(settings, stimBank)
  });
}

export default main;
