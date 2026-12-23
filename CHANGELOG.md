# Changelog

## [0.8.15](https://github.com/kontourai/lookout/compare/v0.8.14...v0.8.15) (2026-12-23)


### Fixes

* move to Forage 1.1 and Traverse 5.2 so robots.txt wildcards are followed ([#158](https://github.com/kontourai/lookout/issues/158)) ([e27e80a](https://github.com/kontourai/lookout/commit/e27e80a09c58302e8de8e7fd59701a103984ac1f))

## [0.8.14](https://github.com/kontourai/lookout/compare/v0.8.13...v0.8.14) (2026-12-18)


### Fixes

* move to Traverse 5.1.7 so a page that fits one request is read whole ([#154](https://github.com/kontourai/lookout/issues/154)) ([42bbe83](https://github.com/kontourai/lookout/commit/42bbe837fdfc2a38c68aace42eec6e57bca2c852))

## [0.8.13](https://github.com/kontourai/lookout/compare/v0.8.12...v0.8.13) (2026-12-17)


### Fixes

* move to Traverse 5.1.6 so prepared text keeps a page's title block ([#152](https://github.com/kontourai/lookout/issues/152)) ([ddd89c2](https://github.com/kontourai/lookout/commit/ddd89c2758be1947abcb926aab5b30bb169184bc))

## [0.8.12](https://github.com/kontourai/lookout/compare/v0.8.11...v0.8.12) (2026-12-16)


### Fixes

* recheck crawl permissions between registered sources ([#150](https://github.com/kontourai/lookout/issues/150)) ([65f1100](https://github.com/kontourai/lookout/commit/65f11006b51d1088765ceb9f05edc25a2323824b))

## [0.8.11](https://github.com/kontourai/lookout/compare/v0.8.10...v0.8.11) (2026-12-14)


### Features

* identify repeated source outcomes across independent checks ([#148](https://github.com/kontourai/lookout/issues/148)) ([532ea11](https://github.com/kontourai/lookout/commit/532ea11f8df75ee02407151f4a4aeafdf0cbfe27))

## [0.8.10](https://github.com/kontourai/lookout/compare/v0.8.9...v0.8.10) (2026-12-14)


### Fixes

* validate stored observations and expose safe extraction reuse ([#147](https://github.com/kontourai/lookout/issues/147)) ([86f6e1a](https://github.com/kontourai/lookout/commit/86f6e1a9a8358c4edd4036093c6e72fe47bad777))


### Documentation

* map source changes to canonical contract guides ([#134](https://github.com/kontourai/lookout/issues/134)) ([a0cb4af](https://github.com/kontourai/lookout/commit/a0cb4af422d9acf69fef50f6b97de03c152a279d))

## [0.8.9](https://github.com/kontourai/lookout/compare/v0.8.8...v0.8.9) (2026-10-16)


### Documentation

* adopt docs-kit gate, Pages site, and MCP bundle ([#119](https://github.com/kontourai/lookout/issues/119)) ([ddc9f57](https://github.com/kontourai/lookout/commit/ddc9f57905969740a20f78ee25d036b742af6cdc))
* declare purpose and building blocks in Corpus v2 ([#124](https://github.com/kontourai/lookout/issues/124)) ([75dbdc8](https://github.com/kontourai/lookout/commit/75dbdc85a6400e28269fcea629528fcaaca763df))
* **readme:** add badges and documentation link to header ([#123](https://github.com/kontourai/lookout/issues/123)) ([54ac241](https://github.com/kontourai/lookout/commit/54ac24173167bc09ed20bc7cd8de4b68bd99afad))
* state drift package dependencies and consumer boundaries ([#127](https://github.com/kontourai/lookout/issues/127)) ([9c310b2](https://github.com/kontourai/lookout/commit/9c310b2ee9e8fdddd1752e419e513fb69a83f892))

## [0.8.8](https://github.com/kontourai/lookout/compare/v0.8.7...v0.8.8) (2026-10-06)


### Fixes

* store and read back captures through a Traverse snapshot store ([#116](https://github.com/kontourai/lookout/issues/116)) ([24cb6be](https://github.com/kontourai/lookout/commit/24cb6be8db72f0e52d473fa6f0dd47e94b65dc2d))

## [0.8.7](https://github.com/kontourai/lookout/compare/v0.8.6...v0.8.7) (2026-10-05)


### Fixes

* **deps:** bump @kontourai/traverse to 5.0.1 ([#113](https://github.com/kontourai/lookout/issues/113)) ([c764d1b](https://github.com/kontourai/lookout/commit/c764d1be0820cf02ffa4dad1616f3409c294da9f))

## [0.8.6](https://github.com/kontourai/lookout/compare/v0.8.5...v0.8.6) (2026-10-01)


### Fixes

* **deps:** traverse 4.1.0, forage 1.0.1; keep in-process valueNormalization out of stored observations ([#109](https://github.com/kontourai/lookout/issues/109)) ([3f00b5d](https://github.com/kontourai/lookout/commit/3f00b5d0fc68f2ec35f9cd9ec5d6b63e3967dc91)), closes [#108](https://github.com/kontourai/lookout/issues/108)

## [0.8.5](https://github.com/kontourai/lookout/compare/v0.8.4...v0.8.5) (2026-10-01)


### Fixes

* one review item per field change, none for resolver or excerpt-cut noise ([#106](https://github.com/kontourai/lookout/issues/106)) ([edfe0ea](https://github.com/kontourai/lookout/commit/edfe0eae77a299738950397ab24e8eef0df346f0))

## [0.8.4](https://github.com/kontourai/lookout/compare/v0.8.3...v0.8.4) (2026-10-01)


### Fixes

* **deps:** bump @kontourai/traverse to 4.0.0 ([#103](https://github.com/kontourai/lookout/issues/103)) ([8fa1bf7](https://github.com/kontourai/lookout/commit/8fa1bf7eb43d0c4fbdcccd0bd2247b266f103fcd))

## [0.8.3](https://github.com/kontourai/lookout/compare/v0.8.2...v0.8.3) (2026-09-29)


### Fixes

* never report a moved field an incomplete prior read as newly observed ([#101](https://github.com/kontourai/lookout/issues/101)) ([3a54e7d](https://github.com/kontourai/lookout/commit/3a54e7dcb2877891123e0309f904644165c8f505))

## [0.8.2](https://github.com/kontourai/lookout/compare/v0.8.1...v0.8.2) (2026-09-29)


### Fixes

* **deps:** bump @kontourai/traverse to 3.0.1 and @kontourai/survey to 8.0.0 ([#99](https://github.com/kontourai/lookout/issues/99)) ([2c7509e](https://github.com/kontourai/lookout/commit/2c7509ef5492b706f826d9511244faf9942c71d5))

## [0.8.1](https://github.com/kontourai/lookout/compare/v0.8.0...v0.8.1) (2026-09-29)


### Features

* anchor new entities against a capped prior's prepared text ([#97](https://github.com/kontourai/lookout/issues/97)) ([fb92e9a](https://github.com/kontourai/lookout/commit/fb92e9ad0d98d96b28d6abdae8bc2c5fac95e3b6)), closes [#96](https://github.com/kontourai/lookout/issues/96)

## [0.8.0](https://github.com/kontourai/lookout/compare/v0.7.0...v0.8.0) (2026-09-29)


### ⚠ BREAKING CHANGES

* ProposalEvidence.confidence and the re-exported ExtractionProposal.confidence are now optional, ExtractionPartial.reason has three more members, and a diff whose current observation is marked incomplete no longer reports missing proposals as removed.

### Features

* take traverse 3.0.0; keep confidence optional and never read an incomplete run as complete ([#94](https://github.com/kontourai/lookout/issues/94)) ([f54b279](https://github.com/kontourai/lookout/commit/f54b279dcfc1f7793596a29e0b6eb45281b2df31))

## [0.7.0](https://github.com/kontourai/lookout/compare/v0.6.0...v0.7.0) (2026-09-28)


### ⚠ BREAKING CHANGES

* `createObserveExtractDiff` requires a `snapshots` store (the store acquisition persists to); it resolves both references to compare their decoding. With Forage 1.0.0, new text captures hash their bytes and carry a new snapshot-reference envelope. A text page whose bytes are not plain UTF-8 (a non-UTF-8 charset, a byte-order mark, or invalid UTF-8) reports `changed` once on its first check after upgrading, and is extracted again. `LookoutErrorKind` gains `history-full`.

### Features

* bound snapshot history with Forage retention; treat a charset change as a new capture ([#92](https://github.com/kontourai/lookout/issues/92)) ([662093c](https://github.com/kontourai/lookout/commit/662093c9f286b2dc8e0f2abb7cdc3df87a94cfe4))

## [0.6.0](https://github.com/kontourai/lookout/compare/v0.5.2...v0.6.0) (2026-09-28)


### ⚠ BREAKING CHANGES

* ObserveExtractRecorder implementations must add lastExtractedSnapshotRef. A byte-identical unchanged-hash check no longer writes a snapshot, and its currentSnapshotRef equals priorSnapshotRef.
* new observation records are `version: 2`. `loadLatest` and `commit` now return `StoredProposalObservation`, which is `StoredProposalObservationV1 | StoredProposalObservationV2`. A version 1 record written under a different locale can still read as `corrupt-state` until it is rewritten. The next commit replaces a version 1 prior with a version 2 record.

### Fixes

* make observation ids independent of the host locale ([#84](https://github.com/kontourai/lookout/issues/84)) ([859824e](https://github.com/kontourai/lookout/commit/859824e54a081b6b8ccb1db76b2d15bad89b0305))
* retry unextracted changes; stop appending repeat captures ([#88](https://github.com/kontourai/lookout/issues/88)) ([6b894ad](https://github.com/kontourai/lookout/commit/6b894ad48047035322b44434c04681a1c5feed2a))

## [0.5.2](https://github.com/kontourai/lookout/compare/v0.5.1...v0.5.2) (2026-08-26)


### Features

* expose verified proposal-head witnesses and bounded comparisons ([#74](https://github.com/kontourai/lookout/issues/74)) ([5fc0c38](https://github.com/kontourai/lookout/commit/5fc0c38221dffaf91130123dbb2f5871da3c590e))

## [0.5.1](https://github.com/kontourai/lookout/compare/v0.5.0...v0.5.1) (2026-08-26)


### Features

* admit exact source captures and checks ([#71](https://github.com/kontourai/lookout/issues/71)) ([9a07b9b](https://github.com/kontourai/lookout/commit/9a07b9b08bc08c207026782b18c3925358a5da5e))

## [0.5.0](https://github.com/kontourai/lookout/compare/v0.4.0...v0.5.0) (2026-08-26)


### Fixes

* admit authenticated observation snapshots ([#68](https://github.com/kontourai/lookout/issues/68)) ([47e2499](https://github.com/kontourai/lookout/commit/47e24997b0a78cc8cbd33e834d185e4f660b32b6))

## [0.4.0](https://github.com/kontourai/lookout/compare/v0.3.6...v0.4.0) (2026-08-26)


### Features

* **kit:** declare builder.build workflow routing ([#61](https://github.com/kontourai/lookout/issues/61)) ([560e709](https://github.com/kontourai/lookout/commit/560e7097356a491a2a84bf9a8fc5cf26426e65d6))


### Fixes

* preserve corrupt snapshot prior failures ([#67](https://github.com/kontourai/lookout/issues/67)) ([47349bb](https://github.com/kontourai/lookout/commit/47349bbd292139850f12a4cf4b19802ff813e2ab))

## [0.3.6](https://github.com/kontourai/lookout/compare/v0.3.5...v0.3.6) (2026-08-02)


### Fixes

* fail the test suite when zero test files are discovered ([#59](https://github.com/kontourai/lookout/issues/59)) ([07d3946](https://github.com/kontourai/lookout/commit/07d3946c17adf04d24a08344ce367d78a18ba3cd)), closes [#55](https://github.com/kontourai/lookout/issues/55)

## [0.3.5](https://github.com/kontourai/lookout/compare/v0.3.4...v0.3.5) (2026-07-28)


### Features

* pluggable SourceStore seam with in-memory construction ([#36](https://github.com/kontourai/lookout/issues/36)) ([#48](https://github.com/kontourai/lookout/issues/48)) ([decc351](https://github.com/kontourai/lookout/commit/decc35139a15d41a950429344bdfd1c9f9380845))

## [0.3.4](https://github.com/kontourai/lookout/compare/v0.3.3...v0.3.4) (2026-07-27)


### Fixes

* **deps:** require forage 0.5.0 so consumers can withhold validators ([#38](https://github.com/kontourai/lookout/issues/38)) ([90200b1](https://github.com/kontourai/lookout/commit/90200b1e94564ec05f47301a50b069fd73db75d1))

## [0.3.3](https://github.com/kontourai/lookout/compare/v0.3.2...v0.3.3) (2026-07-24)


### Fixes

* align integration package generations ([#32](https://github.com/kontourai/lookout/issues/32)) ([d2c72c7](https://github.com/kontourai/lookout/commit/d2c72c70d0336c9cb542843f0ad24fe586595c88))

## [0.3.2](https://github.com/kontourai/lookout/compare/v0.3.1...v0.3.2) (2026-07-20)


### Features

* route semantic drift to review ([409cb59](https://github.com/kontourai/lookout/commit/409cb59be16dcbdbdd1d50e9368e0e7a815e659a))
* route semantic drift to review ([6e82afb](https://github.com/kontourai/lookout/commit/6e82afb2ae03eb6b8255333fa4a0df4d94d81fe2))


### Documentation

* content sweep — accuracy and clarity fixes ([#27](https://github.com/kontourai/lookout/issues/27)) ([8fc656e](https://github.com/kontourai/lookout/commit/8fc656e067acd3505af2ef81dc88552d9b38e70e))

## [0.3.1](https://github.com/kontourai/lookout/compare/v0.3.0...v0.3.1) (2026-07-20)


### Features

* expose exact offline snapshot replay ([#22](https://github.com/kontourai/lookout/issues/22)) ([fb4b4c8](https://github.com/kontourai/lookout/commit/fb4b4c81cc48d7bd848684e7de2b942ea5ceca87))
* observe changed extraction results ([c6d582f](https://github.com/kontourai/lookout/commit/c6d582f89caf9bf5bcb3664b91b81a8d0bac54be))
* observe changed extraction results ([10a9cd4](https://github.com/kontourai/lookout/commit/10a9cd44eada06b64dd6b9e7fb66946e87335196))
* re-point fetch/snapshot layer onto @kontourai/forage (lookout[#11](https://github.com/kontourai/lookout/issues/11)) ([#17](https://github.com/kontourai/lookout/issues/17)) ([099941f](https://github.com/kontourai/lookout/commit/099941fd365f660232155753116fd496e3c98cd1))
* register immutable structured-file sources [skip ci] ([7dbb7b3](https://github.com/kontourai/lookout/commit/7dbb7b3636363d449b74c3e5f001b0a9ad83dc0c))

## [0.3.0](https://github.com/kontourai/lookout/compare/v0.2.0...v0.3.0) (2026-07-15)


### ⚠ BREAKING CHANGES

* createSurveyEmitter (and its SurveyEmitter/EmitSurveyInput/ EmissionResult types) are replaced by createDriftEmitter/DriftEmitter/ EmitDriftInput/DriftResult; DriftResult has no surveyInput field; the @kontourai/survey dependency and the `emit-survey` CLI command are removed (`emit-drift` emits neutral drift). Consumers author trust records themselves via @kontourai/surface.

### Features

* neutral drift emission — decouple lookout from the trust product layer ([#15](https://github.com/kontourai/lookout/issues/15)) ([c9c03eb](https://github.com/kontourai/lookout/commit/c9c03ebf120ef37df0bfdf8ac5d5baa29380e8a8))
* SSRF-guard registered-source fetches via forage egress (lookout[#12](https://github.com/kontourai/lookout/issues/12)) ([#13](https://github.com/kontourai/lookout/issues/13)) ([e4b78a4](https://github.com/kontourai/lookout/commit/e4b78a403cf917e613b79f7735b3f5578da940c5))
* static schema-coverage drift check (checkSchemaCoverage) ([#14](https://github.com/kontourai/lookout/issues/14)) ([ba1f936](https://github.com/kontourai/lookout/commit/ba1f936ef6f3e9b8e969dee491aa41426a16e63f))


### Documentation

* positioning parity — tagline, why-different table, four-verb layering ([ed9a65c](https://github.com/kontourai/lookout/commit/ed9a65cb2038aa2b85d87e62bacd879d5edc64a6))

## [0.2.0](https://github.com/kontourai/lookout/compare/v0.1.0...v0.2.0) (2026-07-11)


### Features

* L1 — LookoutSource registry, drift-check runner, lookout CLI ([#1](https://github.com/kontourai/lookout/issues/1)) ([#6](https://github.com/kontourai/lookout/issues/6)) ([2297b44](https://github.com/kontourai/lookout/commit/2297b44ae6ee2779107e8a685059c86936171ad5))
* L2 — deterministic diff kernel and proposal-set events ([#2](https://github.com/kontourai/lookout/issues/2)) ([#7](https://github.com/kontourai/lookout/issues/7)) ([6525528](https://github.com/kontourai/lookout/commit/65255281175d6f1273407c4077795461ae6ab907))
* L3 — SurveyInput emission over observation diffs ([#3](https://github.com/kontourai/lookout/issues/3)) ([#8](https://github.com/kontourai/lookout/issues/8)) ([ef89335](https://github.com/kontourai/lookout/commit/ef893353717cc972f03e32f1f4052bddd63668b5))


### Documentation

* record 2026-07-06 capture audit in shaping artifact ([b0bc5b6](https://github.com/kontourai/lookout/commit/b0bc5b683ae42fd084c4cd2de011584cf0dd77d1))
* shaping artifact + verified API references for v0.1 backlog ([#1](https://github.com/kontourai/lookout/issues/1)-[#4](https://github.com/kontourai/lookout/issues/4)) ([b001198](https://github.com/kontourai/lookout/commit/b0011980ec6d1f7e734e1efce3d2e1b564678c47))
