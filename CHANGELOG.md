# CHANGELOG

## Unreleased

### Changed
- Record session provenance and fixed block seeds. Separate short runs from the research protocol.

### Fixed
- Fall back to suggested loci at timeout. Ignore drafts in recall scoring, repeated responses and association completion.

## v0.1.0 - 2026-08-29

### Added

- Added the browser companion for canonical T000118.
- Added participant-editable locus setup, route review, source-aligned encoding, ordered typed retrieval, and association reports.
- Added strict locus scoring and paper-aligned serial-order scoring.
- Added isolated TypeScript tests and the shared-runner dispatch workflow.

### Changed

- Replaced PsychoPy textboxes and serial triggers with the shared browser renderer and `browser_event` trigger driver.

### Fixed

- Kept encoding locus names hidden while carrying participant-edited loci into route review and retrieval.
