import {
  set_trial_context,
  type RuntimeView,
  type StimBank,
  type TrialBuilder,
  type TrialSnapshot
} from "psyflow-web";

import {
  resolveLocus,
  scoreRecall,
  type SettingsView,
  type TrialSpec
} from "./utils";

function triggerMap(settings: SettingsView): Record<string, number> {
  const raw = settings.triggers as Record<string, unknown>;
  return ((raw?.map && typeof raw.map === "object") ? raw.map : raw) as Record<string, number>;
}

function unitState(snapshot: TrialSnapshot, label: string): Record<string, unknown> {
  return snapshot.units[label] ?? {};
}

function context(
  trial: TrialBuilder,
  unit: ReturnType<TrialBuilder["unit"]>,
  spec: TrialSpec,
  blockId: string,
  phase: string,
  deadline: number,
  validKeys: string[],
  stimId: string
) {
  set_trial_context(unit, {
    trial_id: trial.trial_id,
    phase,
    deadline_s: deadline,
    valid_keys: validKeys,
    block_id: blockId,
    condition_id: spec.condition_id,
    task_factors: { ...spec },
    stim_id: stimId
  });
}

function normalizeReturn(key: unknown, submitKey: string): string {
  const raw = typeof key === "string" ? key : "";
  return submitKey === "return" && raw === "enter" ? "return" : raw;
}

export function runTrial(
  trial: TrialBuilder,
  spec: TrialSpec,
  options: {
    settings: SettingsView;
    stimBank: StimBank;
    block_id: string;
    block_idx: number;
    target_words: string[];
  }
) {
  const { settings, stimBank, block_id: blockId, block_idx: blockIdx, target_words: targetWords } = options;
  const triggers = triggerMap(settings);
  const demo = settings.preview_mode === "demo";
  trial.setTrialState("subject_id", settings.subject_id);
  trial.setTrialState("run_mode", demo ? "demo" : "human");
  trial.setTrialState("synthetic_fixture", demo);
  trial.setTrialState("schedule_seed", settings.block_seed[blockIdx]);
  const submitKey = String(settings.submit_key ?? "return").trim().toLowerCase() || "return";

  if (spec.stage === "locus_setup") {
    const duration = Number(settings.setup_response_window_s);
    const label = "locus_setup";
    const unit = trial.unit(label).addStim(
      stimBank.get_and_format("locus_setup_heading", {
        position: spec.serial_position,
        total: spec.total_pairs
      }),
      stimBank.get("locus_setup_prompt"),
      stimBank.get_and_format("locus_entry", { locus: spec.locus }),
      stimBank.get("locus_setup_hint")
    );
    context(trial, unit, spec, blockId, label, duration, [submitKey],
      "locus_setup_heading+locus_setup_prompt+locus_entry+locus_setup_hint");
    unit.captureResponse({
      keys: [submitKey],
      duration,
      onset_trigger: triggers.locus_setup_onset,
      response_trigger: { [submitKey]: triggers.locus_setup_submit },
      timeout_trigger: triggers.locus_setup_timeout,
      terminate_on_response: true
    });
    trial.finalize((snapshot, _runtime, helpers) => {
      const state = unitState(snapshot, label);
      const responseKey = normalizeReturn(state.response, submitKey);
      const responseText = String(state.response_text ?? "").trim();
      const row = {
        stage: "locus_setup",
        pair_id: spec.pair_id,
        condition_id: spec.condition_id,
        serial_position: spec.serial_position,
        total_pairs: spec.total_pairs,
        suggested_locus: spec.locus,
        locus_text: responseKey === submitKey && !state.timeout_triggered && responseText ? responseText : spec.locus,
        response_key: responseKey,
        response_rt: typeof state.rt === "number" ? state.rt : null,
        timed_out: state.timeout_triggered === true || !responseKey
      };
      Object.entries(row).forEach(([key, value]) => helpers.setTrialState(key, value));
    });
    return trial;
  }

  if (spec.stage === "encoding") {
    const wordDuration = Number(settings.encoding_word_duration_s);
    const word = trial.unit("encoding_word").addStim(
      stimBank.get_and_format("encoding_position", {
        position: spec.serial_position,
        total: spec.total_pairs
      }),
      stimBank.get_and_format("encoding_word", { word: spec.word.toUpperCase() }),
      stimBank.get("encoding_imagery_reminder")
    );
    context(trial, word, spec, blockId, "encoding_word", wordDuration, [],
      "encoding_position+encoding_word+encoding_imagery_reminder");
    word.show({ duration: wordDuration, onset_trigger: triggers.encoding_word_onset });

    const fixationDuration = Number(settings.encoding_fixation_duration_s);
    const fixation = trial.unit("encoding_fixation").addStim(stimBank.get("fixation"));
    context(trial, fixation, spec, blockId, "encoding_fixation", fixationDuration, [], "fixation");
    fixation.show({
      duration: fixationDuration,
      onset_trigger: triggers.encoding_fixation_onset
    });
    return trial;
  }

  if (spec.stage === "retrieval") {
    const dynamicLocus = (_snapshot: TrialSnapshot, runtime: RuntimeView) =>
      resolveLocus(runtime.getReducedRows(), spec.pair_id, spec.locus);
    const recallDuration = Number(settings.recall_response_window_s);
    const recall = trial.unit("recall_item").addStim(
      (_snapshot, runtime) => stimBank.get_and_format("recall_heading", {
        position: spec.serial_position,
        total: spec.total_pairs,
        locus: dynamicLocus(_snapshot, runtime)
      }),
      stimBank.get("recall_prompt"),
      stimBank.get("recall_entry"),
      stimBank.get("recall_hint")
    );
    context(trial, recall, spec, blockId, "recall_item", recallDuration, [submitKey],
      "recall_heading+recall_prompt+recall_entry+recall_hint");
    recall.captureResponse({
      keys: [submitKey],
      duration: recallDuration,
      onset_trigger: triggers.recall_item_onset,
      response_trigger: { [submitKey]: triggers.recall_submit },
      timeout_trigger: triggers.recall_timeout,
      terminate_on_response: true
    });

    const associationDuration = Number(settings.association_response_window_s);
    const association = trial.unit("association_report").addStim(
      (_snapshot, runtime) => stimBank.get_and_format("association_heading", {
        position: spec.serial_position,
        total: spec.total_pairs,
        locus: dynamicLocus(_snapshot, runtime)
      }),
      stimBank.get("association_prompt"),
      stimBank.get("association_entry"),
      stimBank.get("association_hint")
    );
    context(trial, association, spec, blockId, "association_report", associationDuration, [submitKey],
      "association_heading+association_prompt+association_entry+association_hint");
    association.captureResponse({
      keys: [submitKey],
      duration: associationDuration,
      onset_trigger: triggers.association_report_onset,
      response_trigger: { [submitKey]: triggers.association_submit },
      timeout_trigger: triggers.association_timeout,
      terminate_on_response: true
    });

    trial.finalize((snapshot, runtime, helpers) => {
      const recallState = unitState(snapshot, "recall_item");
      const associationState = unitState(snapshot, "association_report");
      const recallKey = normalizeReturn(recallState.response, submitKey);
      const associationKey = normalizeReturn(associationState.response, submitKey);
      const recallText = String(recallState.response_text ?? "").trim();
      const associationText = String(associationState.response_text ?? "").trim();
      const recallTimeout = recallState.timeout_triggered === true || recallKey !== submitKey;
      const associationTimeout = associationState.timeout_triggered === true || associationKey !== submitKey;
      const scoring = scoreRecall(recallText, spec.word, targetWords, runtime.getReducedRows(), recallTimeout);
      const row = {
        stage: "retrieval",
        pair_id: spec.pair_id,
        condition_id: spec.condition_id,
        serial_position: spec.serial_position,
        total_pairs: spec.total_pairs,
        block_idx: blockIdx,
        locus: resolveLocus(runtime.getReducedRows(), spec.pair_id, spec.locus),
        target_word: spec.word,
        animacy: spec.animacy,
        recall_response_key: recallKey,
        recall_response: recallText,
        recall_rt: typeof recallState.rt === "number" ? recallState.rt : null,
        recall_timeout: recallTimeout,
        ...scoring,
        association_key: associationKey,
        association_report: associationText,
        association_rt: typeof associationState.rt === "number" ? associationState.rt : null,
        association_timeout: associationTimeout,
        association_completed: !associationTimeout && associationText.length > 0
      };
      Object.entries(row).forEach(([key, value]) => helpers.setTrialState(key, value));
    });
    return trial;
  }

  throw new Error(`Unsupported Method-of-Loci stage: ${String(spec.stage)}`);
}

export { runTrial as run_trial };
export default runTrial;
