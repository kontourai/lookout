import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createObservationStore, type ProposalObservationRecordInput } from "../src/index.js";
import { canonicalJson } from "../src/canonical-json.js";

const input = (snapshotRef: string, recordedAt = `${snapshotRef}-recorded`): ProposalObservationRecordInput => ({
  observation: { sourceId: "source-a", snapshotRef, observedAt: `${snapshotRef}-observed`, proposals: [] },
  recordedAt,
  check: { checkedAt: `${snapshotRef}-checked`, resultKind: "changed", currentSnapshotRef: snapshotRef },
});

test("L3-AC4 store distinguishes a missing prior from a corrupt prior", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const store = createObservationStore({ root });
    assert.deepEqual(await store.loadLatest("source-a"), { ok: true, value: null });
    const committed = await store.commit(input("snapshot-1"), null);
    assert.equal(committed.ok, true);
    const latest = await store.loadLatest("source-a");
    assert.equal(latest.ok, true);
    if (!latest.ok || latest.value === null) return;
    const recordPath = path.join(root, latest.value.sourceKey, `${latest.value.observationId}.json`);
    const pointerPath = path.join(root, latest.value.sourceKey, "latest.json");
    const pointerBefore = await readFile(pointerPath);
    await writeFile(recordPath, "{}", "utf8");
    const corrupt = await store.loadLatest("source-a");
    assert.equal(corrupt.ok, false);
    if (!corrupt.ok) assert.equal(corrupt.error.kind, "corrupt-state");
    const attempted = await store.commit(input("snapshot-2"), latest.value.observationId);
    assert.equal(attempted.ok, false);
    assert.deepEqual(await readFile(pointerPath), pointerBefore);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("L3-AC5 retains latest two and a stale CAS never advances latest.json", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const store = createObservationStore({ root });
    const one = await store.commit(input("snapshot-1"), null);
    assert.equal(one.ok, true); if (!one.ok) return;
    const two = await store.commit(input("snapshot-2"), one.value.observationId);
    assert.equal(two.ok, true); if (!two.ok) return;
    const sourceDir = path.join(root, two.value.sourceKey);
    const before = await readFile(path.join(sourceDir, "latest.json"));
    const stale = await store.commit(input("snapshot-stale"), one.value.observationId);
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.error.kind, "continuity-conflict");
    assert.deepEqual(await readFile(path.join(sourceDir, "latest.json")), before);
    const three = await store.commit(input("snapshot-3"), two.value.observationId);
    assert.equal(three.ok, true);
    const records = (await readdir(sourceDir)).filter((name) => name.endsWith(".json") && name !== "latest.json");
    assert.equal(records.length, 2);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("L3-AC5 injected pointer failure restores byte-identical prior state", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const base = createObservationStore({ root });
    const one = await base.commit(input("snapshot-1"), null);
    assert.equal(one.ok, true); if (!one.ok) return;
    const latestPath = path.join(root, one.value.sourceKey, "latest.json");
    const before = await readFile(latestPath);
    const failing = createObservationStore({ root, faults: { beforePointerRename: () => { throw new Error("injected pointer rename"); } } });
    const result = await failing.commit(input("snapshot-2"), one.value.observationId);
    assert.equal(result.ok, false);
    assert.deepEqual(await readFile(latestPath), before);
    const loaded = await base.loadLatest("source-a");
    assert.equal(loaded.ok, true);
    if (loaded.ok) assert.equal(loaded.value?.observationId, one.value.observationId);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("review remediation: same-digest retry failure never deletes the immutable latest record", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const base = createObservationStore({ root }); const value = input("snapshot-1");
    const one = await base.commit(value, null); assert.equal(one.ok, true); if (!one.ok) return;
    const dir = path.join(root, one.value.sourceKey); const recordPath = path.join(dir, `${one.value.observationId}.json`); const pointerPath = path.join(dir, "latest.json");
    const recordBefore = await readFile(recordPath); const pointerBefore = await readFile(pointerPath);
    const failed = await createObservationStore({ root, faults: { beforePointerRename: () => { throw new Error("retry pointer failure"); } } }).commit(value, one.value.observationId);
    assert.equal(failed.ok, false); assert.deepEqual(await readFile(recordPath), recordBefore); assert.deepEqual(await readFile(pointerPath), pointerBefore);
    assert.equal((await base.loadLatest("source-a")).ok, true);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("review remediation: retention preserves current and genuine predecessor with a backward clock", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const store = createObservationStore({ root });
    const one = await store.commit(input("snapshot-1", "2026-07-10T12:00:03Z"), null); assert.equal(one.ok, true); if (!one.ok) return;
    const two = await store.commit(input("snapshot-2", "2026-07-10T12:00:02Z"), one.value.observationId); assert.equal(two.ok, true); if (!two.ok) return;
    const three = await store.commit(input("snapshot-3", "2026-07-10T12:00:01Z"), two.value.observationId); assert.equal(three.ok, true); if (!three.ok) return;
    const names = await readdir(path.join(root, three.value.sourceKey));
    assert.equal(names.includes(`${three.value.observationId}.json`), true); assert.equal(names.includes(`${two.value.observationId}.json`), true); assert.equal(names.includes(`${one.value.observationId}.json`), false);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("review remediation: malformed current schema and hostile source ids return typed errors", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const store = createObservationStore({ root });
    const malformed = await store.commit({ ...input("snapshot"), observation: { ...input("snapshot").observation, proposals: [{} as never] } }, null);
    assert.equal(malformed.ok, false); if (!malformed.ok) assert.equal(malformed.error.kind, "invalid-input");
    const hostile = await store.loadLatest("\ud800"); assert.equal(hostile.ok, false);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("review remediation: pointer ids are strict digests and symlinked state is never followed", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-")); const outside = await mkdtemp(path.join(os.tmpdir(), "lookout-outside-"));
  try {
    const base = createObservationStore({ root }); const one = await base.commit(input("snapshot-1"), null); assert.equal(one.ok, true); if (!one.ok) return;
    const dir = path.join(root, one.value.sourceKey); const pointerPath = path.join(dir, "latest.json");
    await writeFile(pointerPath, JSON.stringify({ version: 1, sourceId: "source-a", observationId: "../outside" }));
    const traversal = await base.loadLatest("source-a"); assert.equal(traversal.ok, false); if (!traversal.ok) assert.equal(traversal.error.kind, "corrupt-state");
    await rm(root, { recursive: true, force: true }); await mkdir(root); await symlink(outside, path.join(root, one.value.sourceKey));
    const marker = path.join(outside, "marker"); await writeFile(marker, "unchanged");
    const refused = await base.commit(input("snapshot-2"), one.value.observationId); assert.equal(refused.ok, false); assert.equal(await readFile(marker, "utf8"), "unchanged"); assert.deepEqual(await readdir(outside), ["marker"]);
  } finally { await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
});

for (const [label, faults] of [
  ["serialization", { beforeSerialize: () => { throw new Error("serialization"); } }],
  ["temp write", { beforeTempWrite: () => { throw new Error("temp write"); } }],
  ["file fsync", { beforeFileSync: () => { throw new Error("file fsync"); } }],
  ["record rename", { beforeRecordRename: () => { throw new Error("record rename"); } }],
  ["pointer rename", { beforePointerRename: () => { throw new Error("pointer rename"); } }],
] as const) {
  test(`review remediation: ${label} failure leaves full prior state byte-identical`, async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
    try {
      const base = createObservationStore({ root }); const one = await base.commit(input("snapshot-1"), null); assert.equal(one.ok, true); if (!one.ok) return;
      const dir = path.join(root, one.value.sourceKey); const beforeNames = await readdir(dir); const before = new Map(await Promise.all(beforeNames.map(async (name) => [name, await readFile(path.join(dir, name))] as const)));
      const result = await createObservationStore({ root, faults }).commit(input("snapshot-2"), one.value.observationId); assert.equal(result.ok, false);
      const afterNames = await readdir(dir); assert.deepEqual(afterNames, beforeNames); for (const name of afterNames) assert.deepEqual(await readFile(path.join(dir, name)), before.get(name));
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}

test("review remediation: prune failure is a committed warning", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const one = await createObservationStore({ root }).commit(input("snapshot-1"), null); assert.equal(one.ok, true); if (!one.ok) return;
    const two = await createObservationStore({ root, faults: { beforePrune: () => { throw new Error("prune"); } } }).commit(input("snapshot-2"), one.value.observationId);
    assert.equal(two.ok, true); if (two.ok) assert.match(two.warnings?.[0] ?? "", /prune/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("second review: record directory-fsync failure restores the complete precommit state", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const base = createObservationStore({ root }); const one = await base.commit(input("snapshot-1"), null); assert.equal(one.ok, true); if (!one.ok) return;
    const dir = path.join(root, one.value.sourceKey); const names = await readdir(dir); const before = new Map(await Promise.all(names.map(async (name) => [name, await readFile(path.join(dir, name))] as const)));
    const failed = await createObservationStore({ root, faults: { beforeDirectorySync(kind) { if (kind === "record") throw new Error("record directory fsync"); } } }).commit(input("snapshot-2"), one.value.observationId);
    assert.equal(failed.ok, false); assert.deepEqual(await readdir(dir), names); for (const name of names) assert.deepEqual(await readFile(path.join(dir, name)), before.get(name));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("second review: pointer directory-fsync failure keeps a readable valid commit and reports durability warning", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const base = createObservationStore({ root }); const one = await base.commit(input("snapshot-1"), null); assert.equal(one.ok, true); if (!one.ok) return;
    const result = await createObservationStore({ root, faults: { beforeDirectorySync(kind) { if (kind === "pointer") throw new Error("pointer directory fsync"); } } }).commit(input("snapshot-2"), one.value.observationId);
    assert.equal(result.ok, true); if (!result.ok) return; assert.match(result.warnings?.[0] ?? "", /pointer rename completed but directory fsync failed/);
    const latest = await base.loadLatest("source-a"); assert.equal(latest.ok, true); if (latest.ok) assert.equal(latest.value?.observationId, result.value.observationId);
    const files = await readdir(path.join(root, result.value.sourceKey)); assert.equal(files.includes(`${result.value.observationId}.json`), true);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("verified head reads an existing public record, remains stable across restart, and detects a later writer", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-head-witness-"));
  try {
    const firstStore = createObservationStore({ root });
    const first = await firstStore.commit(input("snapshot-1"), null); assert.equal(first.ok, true); if (!first.ok) return;
    const read = await firstStore.readVerifiedHead("source-a");
    assert.equal(read.kind, "verified"); if (read.kind !== "verified") return;
    assert.equal(read.observationId, first.value.observationId); assert.equal(read.snapshotRef, "snapshot-1");
    const restarted = createObservationStore({ root });
    const again = await restarted.readVerifiedHead("source-a");
    assert.equal(again.kind, "verified"); if (again.kind !== "verified") return;
    assert.equal(again.witness.token, read.witness.token, "a stable store has a stable opaque witness");
    assert.deepEqual(await restarted.compareHeadWitness(read.witness), { kind: "matches", sourceId: "source-a", observationId: first.value.observationId });
    const second = await restarted.commit(input("snapshot-2"), first.value.observationId); assert.equal(second.ok, true);
    assert.deepEqual(await firstStore.compareHeadWitness(read.witness), { kind: "changed" });
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("head comparison reads only bounded pointer and metadata, never the proposal record body", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-head-witness-"));
  try {
    const store = createObservationStore({ root }); const committed = await store.commit(input("snapshot-1"), null); assert.equal(committed.ok, true); if (!committed.ok) return;
    const read = await store.readVerifiedHead("source-a"); assert.equal(read.kind, "verified"); if (read.kind !== "verified") return;
    let recordReads = 0;
    const compared = createObservationStore({ root, faults: { beforeHeadRecordRead: () => { recordReads += 1; } } });
    assert.equal((await compared.compareHeadWitness(read.witness)).kind, "matches");
    assert.equal(recordReads, 0, "comparison never opens or authenticates proposal bytes");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("head witness rejects pending, incomplete, symlinked, and over-limit metadata without writes", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-head-witness-")); const outside = await mkdtemp(path.join(os.tmpdir(), "lookout-head-witness-outside-"));
  try {
    const store = createObservationStore({ root }); const committed = await store.commit(input("snapshot-1"), null); assert.equal(committed.ok, true); if (!committed.ok) return;
    const read = await store.readVerifiedHead("source-a"); assert.equal(read.kind, "verified"); if (read.kind !== "verified") return;
    const dir = path.join(root, committed.value.sourceKey); const pointer = path.join(dir, "latest.json"); const before = await readFile(pointer, "utf8");
    await writeFile(path.join(dir, ".lock"), "pending"); assert.equal((await store.compareHeadWitness(read.witness)).kind, "unavailable"); await rm(path.join(dir, ".lock"));
    await writeFile(path.join(dir, "orphan"), "x"); assert.equal((await store.compareHeadWitness(read.witness)).kind, "corrupt"); await rm(path.join(dir, "orphan"));
    await rm(pointer); await symlink(path.join(outside, "pointer"), pointer); assert.equal((await store.compareHeadWitness(read.witness)).kind, "corrupt"); await rm(pointer); await writeFile(pointer, before);
    assert.equal((await store.readVerifiedHead("source-a", { maxEntries: 1 })).kind, "unavailable");
    assert.equal(await readFile(pointer, "utf8"), before, "all witness reads are zero-write");
  } finally { await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
});

test("valid heads exceeding caller byte limits are unavailable without changing the store", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-head-witness-"));
  try {
    const store = createObservationStore({ root }); const committed = await store.commit(input("snapshot-1"), null); assert.equal(committed.ok, true); if (!committed.ok) return;
    const normal = await store.readVerifiedHead("source-a"); assert.equal(normal.kind, "verified"); if (normal.kind !== "verified") return;
    const pointer = path.join(root, committed.value.sourceKey, "latest.json"); const before = await readFile(pointer, "utf8");
    assert.deepEqual(await store.readVerifiedHead("source-a", { maxRecordBytes: 1 }), { kind: "unavailable" });
    assert.deepEqual(await store.compareHeadWitness(normal.witness, { maxPointerBytes: 1 }), { kind: "unavailable" });
    assert.equal(await readFile(pointer, "utf8"), before);
    assert.equal((await store.readVerifiedHead("source-a")).kind, "verified");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("head read fence rejects an ABA pointer replacement around strong record authentication", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-head-witness-"));
  try {
    const base = createObservationStore({ root }); const committed = await base.commit(input("snapshot-1"), null); assert.equal(committed.ok, true); if (!committed.ok) return;
    const dir = path.join(root, committed.value.sourceKey); const pointer = path.join(dir, "latest.json"); const bytes = await readFile(pointer, "utf8");
    const raced = createObservationStore({ root, faults: { beforeHeadAfterFence: () => { writeFileSync(pointer, `${bytes}\n`, "utf8"); } } });
    assert.equal((await raced.readVerifiedHead("source-a")).kind, "unavailable");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("head APIs contain malformed pointers and hostile witness access before capability reads", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-head-witness-"));
  try {
    const store = createObservationStore({ root }); const committed = await store.commit(input("snapshot-1"), null); assert.equal(committed.ok, true); if (!committed.ok) return;
    const read = await store.readVerifiedHead("source-a"); assert.equal(read.kind, "verified"); if (read.kind !== "verified") return;
    const pointer = path.join(root, committed.value.sourceKey, "latest.json");
    await writeFile(pointer, "null", "utf8");
    assert.equal((await store.compareHeadWitness(read.witness)).kind, "corrupt");
    await writeFile(pointer, "[]", "utf8");
    assert.equal((await store.readVerifiedHead("source-a")).kind, "corrupt");
    const hostile = Object.create(null, { kind: { get() { throw new Error("must not inspect after I/O"); } } });
    assert.deepEqual(await store.compareHeadWitness(hostile as never), { kind: "corrupt" });
    assert.equal((await store.readVerifiedHead("x".repeat(257))).kind, "unsupported");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("head witness snapshots own data before I/O and rejects accessor and proxy inputs", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-head-witness-"));
  try {
    const store = createObservationStore({ root }); const committed = await store.commit(input("snapshot-1"), null); assert.equal(committed.ok, true); if (!committed.ok) return;
    const read = await store.readVerifiedHead("source-a"); assert.equal(read.kind, "verified"); if (read.kind !== "verified") return;
    let accesses = 0;
    const mutable = Object.create(null, { ...Object.getOwnPropertyDescriptors(read.witness), sourceId: { get() { accesses += 1; return "source-b"; }, enumerable: true } });
    assert.deepEqual(await store.compareHeadWitness(mutable as never), { kind: "corrupt" }); assert.equal(accesses, 0);
    assert.deepEqual(await store.compareHeadWitness(new Proxy(read.witness, {})), { kind: "corrupt" });
    const limits = Object.create(null, { maxEntries: { get() { throw new Error("limit getter"); }, enumerable: true } });
    assert.deepEqual(await store.readVerifiedHead("source-a", limits), { kind: "unsupported" });
    assert.deepEqual(await store.compareHeadWitness(read.witness, new Proxy({}, {})), { kind: "unsupported" });
    const revoked = Proxy.revocable({}, {}); revoked.revoke();
    assert.deepEqual(await store.readVerifiedHead("source-a", revoked.proxy), { kind: "unsupported" });
    assert.deepEqual(await store.compareHeadWitness(read.witness, revoked.proxy), { kind: "unsupported" });
    assert.deepEqual(await store.compareHeadWitness({ ...read.witness, version: 2 } as never), { kind: "unsupported" });
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("concrete relative roots bind at construction and comparison never opens an unreadable proposal body", async () => {
  const base = await mkdtemp(path.join(os.tmpdir(), "lookout-head-witness-cwd-")); const original = process.cwd();
  try {
    const a = path.join(base, "a"); const b = path.join(base, "b"); await mkdir(a); await mkdir(b); process.chdir(a);
    const relative = createObservationStore({ root: "store" }); const one = await relative.commit(input("snapshot-a"), null); assert.equal(one.ok, true); if (!one.ok) return;
    process.chdir(b); const other = createObservationStore({ root: path.join(b, "store") }); assert.equal((await other.commit(input("snapshot-b"), null)).ok, true);
    const head = await relative.readVerifiedHead("source-a"); assert.equal(head.kind, "verified"); if (head.kind !== "verified") return; assert.equal(head.snapshotRef, "snapshot-a");
    const record = path.join(a, "store", one.value.sourceKey, `${one.value.observationId}.json`); await chmod(record, 0o000);
    assert.equal((await relative.compareHeadWitness(head.witness)).kind, "changed", "comparison reaches metadata but never opens unreadable proposal bytes");
    await chmod(record, 0o600);
  } finally { process.chdir(original); await rm(base, { recursive: true, force: true }); }
});

test("a proposal whose value has array holes commits and reloads", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const store = createObservationStore({ root });
    const base = input("snapshot-sparse");
    const sparse: ProposalObservationRecordInput = { ...base, observation: { ...base.observation, proposals: [{
      fieldPath: "entries[].value", candidateValue: [, "x"], confidence: 0.9, extractor: "example-extractor:v1", provenance: { locator: "chars:0-1", excerpt: "x" },
    }] } };
    const committed = await store.commit(sparse, null);
    assert.equal(committed.ok, true);
    const latest = await store.loadLatest("source-a");
    assert.equal(latest.ok, true, latest.ok ? "" : `${latest.error.kind}: ${latest.error.message}`);
    if (latest.ok) assert.deepEqual(latest.value?.proposals[0]?.candidateValue, [null, "x"]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

const proposalInput = (proposal: ProposalObservationRecordInput["observation"]["proposals"][number]): ProposalObservationRecordInput => {
  const base = input("snapshot-typed", "2026-10-01T00:00:00Z");
  return { ...base, observation: { ...base.observation, proposals: [proposal] } };
};
const typedProposal = { fieldPath: "rate", candidateValue: 2.1, extractor: "example-extractor:v1", provenance: { locator: "chars:0-3", excerpt: "2.1" } };

test("observations that differ only by an in-process valueNormalization get the same observationId", async () => {
  const typedRoot = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  const rewrittenRoot = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const typed = await createObservationStore({ root: typedRoot }).commit(proposalInput(typedProposal), null);
    const rewrittenStore = createObservationStore({ root: rewrittenRoot });
    const rewritten = await rewrittenStore.commit(proposalInput({ ...typedProposal, valueNormalization: { kind: "string-to-number", from: "2.1" } }), null);
    assert.equal(typed.ok, true); assert.equal(rewritten.ok, true);
    if (!typed.ok || !rewritten.ok) return;
    assert.equal(rewritten.value.observationId, typed.value.observationId);
    // Pinned so a change to what the digest covers shows up here.
    assert.equal(typed.value.observationId, "99e64099e2bf0de24359b8ef27e8c0f52567a97095c79229d90ebc2c2768d29a");
    assert.equal(Object.hasOwn(rewritten.value.proposals[0]!, "valueNormalization"), false);
    const stored = await readFile(path.join(rewrittenRoot, rewritten.value.sourceKey, `${rewritten.value.observationId}.json`), "utf8");
    assert.equal(stored.includes("valueNormalization"), false);
    const latest = await rewrittenStore.loadLatest("source-a");
    assert.equal(latest.ok, true);
    if (latest.ok) assert.equal(latest.value?.proposals[0]?.candidateValue, 2.1);
    // A different value still gets a different id.
    const other = await createObservationStore({ root: typedRoot }).commit(proposalInput({ ...typedProposal, candidateValue: 2.2 }), typed.value.observationId);
    assert.equal(other.ok, true);
    if (other.ok) assert.notEqual(other.value.observationId, typed.value.observationId);
  } finally { await rm(typedRoot, { recursive: true, force: true }); await rm(rewrittenRoot, { recursive: true, force: true }); }
});

test("a stored record that already carries valueNormalization still loads and verifies", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const store = createObservationStore({ root });
    const seeded = await store.commit(proposalInput(typedProposal), null);
    assert.equal(seeded.ok, true); if (!seeded.ok) return;
    // The record an earlier version wrote for the same observation: the key is
    // in the stored bytes and under the digest.
    const { observationId: _seededId, ...seededBody } = seeded.value;
    const body = { ...seededBody, proposals: [{ ...typedProposal, valueNormalization: { kind: "string-to-number", from: "2.1" } }] };
    const observationId = createHash("sha256").update(`${canonicalJson(body)}\n`).digest("hex");
    assert.notEqual(observationId, seeded.value.observationId);
    const dir = path.join(root, seeded.value.sourceKey);
    await writeFile(path.join(dir, `${observationId}.json`), `${canonicalJson({ ...body, observationId })}\n`, "utf8");
    await writeFile(path.join(dir, "latest.json"), `${canonicalJson({ version: 1, sourceId: "source-a", observationId })}\n`, "utf8");
    const latest = await store.loadLatest("source-a");
    assert.equal(latest.ok, true, latest.ok ? "" : `${latest.error.kind}: ${latest.error.message}`);
    if (!latest.ok) return;
    assert.equal(latest.value?.observationId, observationId);
    assert.deepEqual((latest.value?.proposals[0] as { valueNormalization?: unknown }).valueNormalization, { kind: "string-to-number", from: "2.1" });
    const head = await store.readVerifiedHead("source-a");
    assert.equal(head.kind, "verified");
    // And it is a usable prior for the next commit.
    const next = await store.commit(input("snapshot-next"), observationId);
    assert.equal(next.ok, true);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("unreadable row positions and sparse proposals cannot replace the last readable observation", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const store = createObservationStore({ root });
    const prior = await store.commit(input("snapshot-valid"), null);
    assert.equal(prior.ok, true);
    if (!prior.ok) return;
    const next = input("snapshot-next");
    const indexed = { ...typedProposal, fieldPath: "entries[].rows[].rate", pathIndices: [1, 0] };
    const invalid = [
      { ...next, observation: { ...next.observation, proposals: new Array<typeof indexed>(1) } },
      proposalInput({ ...indexed, pathIndices: new Array<number>(2) }),
      { ...next, recordedAt: "" },
      { ...next, check: { ...next.check, checkedAt: "" } },
    ];
    for (const candidate of invalid) {
      const result = await store.commit(candidate, prior.value.observationId);
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.error.kind, "invalid-input");
      assert.deepEqual(await store.loadLatest("source-a"), prior);
    }
    const saved = await store.commit(proposalInput(indexed), prior.value.observationId);
    assert.equal(saved.ok, true);
    assert.deepEqual(await store.loadLatest("source-a"), saved);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("the saved row belongs to the input at commit time", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lookout-observations-"));
  try {
    const store = createObservationStore({ root });
    const positions = [1, 0];
    const pending = store.commit(proposalInput({ ...typedProposal, fieldPath: "entries[].rows[].rate", pathIndices: positions }), null);
    positions[0] = 2;
    const saved = await pending;
    assert.equal(saved.ok, true);
    if (saved.ok) assert.deepEqual(saved.value.proposals[0].pathIndices, [1, 0]);
    assert.deepEqual(await store.loadLatest("source-a"), saved);
  } finally { await rm(root, { recursive: true, force: true }); }
});
