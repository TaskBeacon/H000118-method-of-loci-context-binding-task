# T000118 → H000118 transfer note

## Source of truth

`T000118-method-of-loci-context-binding-task` is canonical. The browser package was authored only after its build, plot, QA, scripted-simulation, and sampler-simulation states were stable.

## Alignment matrix

| Contract | Python canonical | Browser companion | Status |
|---|---|---|---|
| Task identity | `method-of-loci-context-binding-task`, v0.1.0 | same slug/title/version; matching H000118 | aligned |
| Locus route | 20 editable suggested loci | same 20 values and edit order | aligned |
| Word materials | released W4D2 20-word subset and animacy | exact copy and order | aligned |
| Setup | prefilled editable textbox, Return, 60 s ceiling | same | aligned |
| Route review | complete two-column participant route, Space | same | aligned |
| Encoding | position + word + imagery reminder 12 s; no locus; fixation 1 s | same | aligned |
| Retrieval | visible locus → typed word → typed interaction | same | aligned |
| Response windows | 60 s word and 60 s association | same | aligned |
| Strict scoring | normalized exact word at original locus | same | aligned |
| Serial scoring | recognize target; remove duplicates; compare to previous recognized encoding position | same | aligned |
| Categories | omission/duplicate/intrusion/correct locus/known item wrong locus | same | aligned |
| Trigger map | 1/2, 10/19, 20–22, 30–31, 40–42, 50–52, 60 | same codes | aligned |
| Reduced data | one row per retrieval pair plus separate setup/stage artifacts | one row per setup item and one row per retrieval pair; raw browser stages separate | semantically aligned |

## Intentional browser-only differences

- The shared `psyflow-web` shell owns participant registration, responsive rendering, session lifecycle, and downloads.
- Hardware serial triggers are represented as browser events; numeric task codes are unchanged.
- Browser keyboard events report Enter as `enter`; reduced data normalizes it to canonical `return`.
- HTML text inputs replace PsychoPy textboxes. Prefill, editable state, maximum duration, and semantic layout are preserved.
- The browser reduced CSV retains setup rows so participant-edited loci can be audited; scored summaries filter to retrieval rows only.

These differences affect delivery mechanics, not the manipulation, stage order, material identity, timings, response semantics, or scoring interpretation.

## Integration

The repository is source-only and contains no `node_modules`, app shell, Vite config, or build output. `.github/workflows/notify-psyflow-web.yml` dispatches a shared-runner refresh after pushes to `main` when `TASKBEACON_ORG_DISPATCH_TOKEN` is configured with `Contents: Read and write` access to `TaskBeacon/psyflow-web` (and organization approval if required).

## Validation record

Validated on 2026-08-29:

- isolated task TypeScript compilation: PASS;
- task-specific scoring and schedule tests: 4/4 PASS;
- TAPS web contract: 5 PASS, 0 WARN, 0 FAIL;
- shared production-site build with the canonical 20-item configuration: PASS;
- browser run with a two-item verification profile: PASS;
- participant-edited locus propagated into route review, retrieval prompt, and reduced output: PASS;
- one exact hit and one intrusion produced strict and serial scores of 1/2: PASS;
- raw JSONL, reduced CSV, and reduced JSON downloads were created and inspected: PASS;
- browser console warnings/errors: 0.

The text-entry smoke test used the current workspace `psyflow-web` runtime seam, which includes the generic `response_text` stage-state field used by existing typed-response tasks. No shared-runner files were changed or claimed by this H repository.
