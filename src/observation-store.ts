import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, opendir, readFile, readdir, realpath, rename, rm, unlink } from "node:fs/promises";
import path from "node:path";
import { types } from "node:util";
import { validatePreparedArtifact, type ExtractionProposal, type PreparedArtifact } from "@kontourai/traverse";
import { canonicalJson, compareCodeUnits } from "./canonical-json.js";
import type { ProposalSetIncompleteness, ProposalSetObservation } from "./proposal-diff.js";
import { validIncompleteness } from "./incompleteness.js";

export interface ObservationCheckAnchor {
  readonly checkedAt: string;
  readonly resultKind: "changed" | "unchanged-hash";
  readonly currentSnapshotRef: string;
}

export interface ProposalObservationRecordInput {
  readonly observation: ProposalSetObservation;
  readonly recordedAt: string;
  readonly check: ObservationCheckAnchor;
}

export interface StoredProposalObservationV1 {
  readonly version: 1;
  readonly observationId: string;
  readonly sourceKey: string;
  readonly sourceId: string;
  readonly snapshotRef: string;
  readonly observedAt: string;
  readonly recordedAt: string;
  readonly check: ObservationCheckAnchor;
  readonly proposals: readonly ExtractionProposal[];
  /**
   * Present when the observation's extraction did not read all of its text.
   * Covered by the digest; records without it are unchanged and still verify.
   */
  readonly incomplete?: ProposalSetIncompleteness;
  /**
   * Traverse's identity for the observation's prepared text, when the caller
   * supplied one. Covered by the digest; records without it still verify.
   */
  readonly preparedArtifact?: PreparedArtifact;
}

/**
 * Same fields as version 1. The observationId is computed over code-unit-ordered
 * canonical JSON, so it does not depend on the host locale. New records are
 * always version 2.
 */
export interface StoredProposalObservationV2 extends Omit<StoredProposalObservationV1, "version"> {
  readonly version: 2;
}

export type StoredProposalObservation = StoredProposalObservationV1 | StoredProposalObservationV2;

export type ObservationStoreErrorKind = "invalid-input" | "corrupt-state" | "continuity-conflict" | "io-error";
export interface ObservationStoreError { readonly kind: ObservationStoreErrorKind; readonly message: string; readonly cause?: unknown }
export type ObservationStoreResult<T> = { readonly ok: true; readonly value: T; readonly warnings?: readonly string[] } | { readonly ok: false; readonly error: ObservationStoreError };

export interface ObservationStore {
  loadLatest(sourceId: string): Promise<ObservationStoreResult<StoredProposalObservation | null>>;
  commit(input: ProposalObservationRecordInput, expectedPriorId: string | null): Promise<ObservationStoreResult<StoredProposalObservation>>;
}

/** Finite caller-controlled ceilings for a verified proposal-head read. */
export interface VerifiedHeadLimits {
  readonly maxEntries?: number;
  readonly maxIndexBytes?: number;
  readonly maxPointerBytes?: number;
  readonly maxRecordBytes?: number;
}

export interface ProposalHeadWitnessV1 {
  readonly kind: "lookout.proposal-head-witness/v1";
  readonly version: 1;
  readonly sourceId: string;
  readonly observationId: string;
  /** Opaque binding of this store scope and its bounded metadata-as-of state. */
  readonly token: string;
}

export type VerifiedHeadRead =
  | { readonly kind: "verified"; readonly sourceId: string; readonly observationId: string; readonly snapshotRef: string; readonly witness: ProposalHeadWitnessV1 }
  | { readonly kind: "missing" | "unavailable" | "corrupt" | "unsupported" };
export type HeadWitnessComparison =
  | { readonly kind: "matches"; readonly sourceId: string; readonly observationId: string }
  | { readonly kind: "changed" | "missing" | "unavailable" | "corrupt" | "unsupported" };

/** Additive concrete-store capability. Generic ObservationStore implementations need not provide it. */
export interface VerifiedHeadObservationStore {
  readVerifiedHead(sourceId: string, limits?: VerifiedHeadLimits): Promise<VerifiedHeadRead>;
  compareHeadWitness(witness: ProposalHeadWitnessV1, limits?: VerifiedHeadLimits): Promise<HeadWitnessComparison>;
}

export interface ObservationStoreFaults {
  readonly beforeSerialize?: () => void;
  readonly beforeTempWrite?: (kind: "record" | "pointer") => void;
  readonly beforeFileSync?: (kind: "record" | "pointer") => void;
  readonly beforeRecordRename?: () => void;
  readonly beforePointerRename?: () => void;
  readonly beforeDirectorySync?: (kind: "record" | "pointer") => void;
  readonly beforePrune?: () => void;
  /** Test-only fence hooks; production callers do not supply them. */
  readonly beforeHeadStrongLoad?: () => void;
  readonly beforeHeadRecordRead?: () => void;
  readonly beforeHeadAfterFence?: () => void;
}
export interface CreateObservationStoreOptions { readonly root?: string; readonly faults?: ObservationStoreFaults }

const VERIFIED_HEAD_MAX: Readonly<{ maxEntries: number; maxIndexBytes: number; maxPointerBytes: number; maxRecordBytes: number }> = Object.freeze({ maxEntries: 8, maxIndexBytes: 8 * 1024, maxPointerBytes: 8 * 1024, maxRecordBytes: 1024 * 1024 });
type ResolvedHeadLimits = typeof VERIFIED_HEAD_MAX;
type FileIdentity = Readonly<{ dev: string; ino: string; mode: string; size: string; ctimeNs: string; mtimeNs: string }>;
type HeadMetadata = Readonly<{ root: FileIdentity; rootRealpath: string; source: FileIdentity; names: readonly string[]; pointer: string; pointerIdentity: FileIdentity; observationId: string; record: FileIdentity }>;
type HeadInspection = { readonly kind: "ready"; readonly metadata: HeadMetadata } | { readonly kind: "missing" | "unavailable" | "corrupt" | "unsupported" };

function sourceKey(sourceId: string): string {
  return `${encodeURIComponent(sourceId).replaceAll("%", "_").slice(0, 48)}-${createHash("sha256").update(sourceId).digest("hex").slice(0, 16)}`;
}

function canonical(value: unknown): string { return `${canonicalJson(value)}\n`; }
function digest(body: Omit<StoredProposalObservation, "observationId">): string {
  return createHash("sha256").update(body.version === 1 ? legacyCanonical(body) : canonical(body)).digest("hex");
}

// Version 1 digests only. Version 1 records were hashed with keys sorted by the
// host locale and then rebuilt with Object.fromEntries, which moves integer-like
// keys first. A version 1 record therefore verifies only under a locale that
// collates its keys the way the writing host did. Do not use this for new records.
function legacyStable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(legacyStable);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, legacyStable(item)]));
  return value;
}
function legacyCanonical(value: unknown): string { return `${JSON.stringify(legacyStable(value))}\n`; }

function resolveHeadLimits(limits: VerifiedHeadLimits | undefined): ResolvedHeadLimits | null {
  try {
    if (limits !== undefined && (!limits || typeof limits !== "object" || types.isProxy(limits) || Array.isArray(limits))) return null;
  } catch { return null; }
  let supplied: Record<string, unknown>;
  try {
    const descriptors = limits === undefined ? {} : Object.getOwnPropertyDescriptors(limits);
    if (Object.keys(descriptors).some((key) => !Object.hasOwn(VERIFIED_HEAD_MAX, key) || descriptors[key]?.get || descriptors[key]?.set)) return null;
    supplied = Object.fromEntries(Object.entries(descriptors).map(([key, descriptor]) => [key, descriptor.value]));
  } catch { return null; }
  const resolved = { ...VERIFIED_HEAD_MAX };
  for (const key of Object.keys(VERIFIED_HEAD_MAX) as Array<keyof ResolvedHeadLimits>) {
    const value = supplied[key];
    if (value === undefined) continue;
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0 || value > VERIFIED_HEAD_MAX[key]) return null;
    resolved[key] = value;
  }
  return resolved;
}

async function lstatHead(file: string) { return lstat(file, { bigint: true }); }
function identity(stats: Awaited<ReturnType<typeof lstatHead>>): FileIdentity {
  return { dev: String(stats.dev), ino: String(stats.ino), mode: String(stats.mode), size: String(stats.size), ctimeNs: String(stats.ctimeNs), mtimeNs: String(stats.mtimeNs) };
}
function sameIdentity(left: FileIdentity, right: FileIdentity): boolean { return canonical(left) === canonical(right); }
function headToken(rootRealpath: string, sourceId: string, metadata: HeadMetadata): string {
  return createHash("sha256").update(canonical({ kind: "lookout.proposal-head-witness/v1", version: 1, rootRealpath, sourceId, metadata })).digest("hex");
}
function errno(cause: unknown): string | undefined { return (cause as NodeJS.ErrnoException | undefined)?.code; }

function boundedSourceId(sourceId: unknown): sourceId is string {
  return typeof sourceId === "string" && sourceId.length > 0 && sourceId.length <= 256 && Buffer.byteLength(sourceId) <= 512;
}

async function boundedText(file: string, maximum: number): Promise<{ readonly kind: "ok"; readonly text: string; readonly identity: FileIdentity } | { readonly kind: "unavailable" | "corrupt" }> {
  let handle;
  try {
    const before = await lstatHead(file);
    if (before.isSymbolicLink() || !before.isFile()) return { kind: "corrupt" };
    if (before.size > BigInt(maximum)) return { kind: "unavailable" };
    handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const opened = await handle.stat({ bigint: true });
    if (!opened.isFile() || !sameIdentity(identity(before), identity(opened)) || opened.size > BigInt(maximum)) return { kind: "unavailable" };
    const buffer = Buffer.alloc(Number(opened.size) + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    const after = await handle.stat({ bigint: true });
    if (!sameIdentity(identity(opened), identity(after)) || bytesRead !== Number(opened.size) || bytesRead > maximum) return { kind: "unavailable" };
    return { kind: "ok", text: buffer.subarray(0, bytesRead).toString("utf8"), identity: identity(after) };
  } catch (cause) { return errno(cause) === "ENOENT" ? { kind: "unavailable" } : { kind: "unavailable" }; }
  finally { await handle?.close().catch(() => undefined); }
}

async function inspectHead(root: string, sourceId: string, limits: ResolvedHeadLimits): Promise<HeadInspection> {
  if (!boundedSourceId(sourceId)) return { kind: "unsupported" };
  let key: string;
  try { key = sourceKey(sourceId); } catch { return { kind: "unsupported" }; }
  let rootStats;
  try { rootStats = await lstatHead(root); } catch (cause) { return errno(cause) === "ENOENT" ? { kind: "missing" } : { kind: "unavailable" }; }
  if (rootStats.isSymbolicLink() || !rootStats.isDirectory()) return { kind: "corrupt" };
  let rootRealpath: string;
  try { rootRealpath = await realpath(root); } catch { return { kind: "unavailable" }; }
  const dir = path.join(root, key);
  let sourceStats;
  try { sourceStats = await lstatHead(dir); } catch (cause) { return errno(cause) === "ENOENT" ? { kind: "missing" } : { kind: "unavailable" }; }
  if (sourceStats.isSymbolicLink() || !sourceStats.isDirectory()) return { kind: "corrupt" };
  const names: string[] = [];
  let indexBytes = 0;
  try {
    const directory = await opendir(dir, { bufferSize: 1 });
    try {
      for await (const entry of directory) {
        if (names.length >= limits.maxEntries) return { kind: "unavailable" };
        indexBytes += Buffer.byteLength(entry.name);
        if (indexBytes > limits.maxIndexBytes) return { kind: "unavailable" };
        if (entry.name === ".lock" || entry.name.includes(".tmp-")) return { kind: "unavailable" };
        if (entry.name !== "latest.json" && !/^[a-f0-9]{64}\.json$/.test(entry.name)) return { kind: "corrupt" };
        const entryStats = await lstatHead(path.join(dir, entry.name));
        if (entryStats.isSymbolicLink() || !entryStats.isFile()) return { kind: "corrupt" };
        names.push(entry.name);
      }
    } finally { await directory.close().catch(() => undefined); }
  } catch { return { kind: "unavailable" }; }
  names.sort();
  if (!names.includes("latest.json")) return names.length === 0 ? { kind: "missing" } : { kind: "corrupt" };
  const pointerRead = await boundedText(path.join(dir, "latest.json"), limits.maxPointerBytes);
  if (pointerRead.kind !== "ok") return pointerRead;
  let pointer: { version?: unknown; sourceId?: unknown; observationId?: unknown };
  try { pointer = JSON.parse(pointerRead.text) as typeof pointer; } catch { return { kind: "corrupt" }; }
  if (!pointer || typeof pointer !== "object" || Array.isArray(pointer) || pointer.version !== 1 || pointer.sourceId !== sourceId || typeof pointer.observationId !== "string" || !/^[a-f0-9]{64}$/.test(pointer.observationId)) return { kind: "corrupt" };
  const recordName = `${pointer.observationId}.json`;
  if (!names.includes(recordName)) return { kind: "corrupt" };
  let recordStats;
  try { recordStats = await lstatHead(path.join(dir, recordName)); } catch { return { kind: "unavailable" }; }
  if (recordStats.isSymbolicLink() || !recordStats.isFile()) return { kind: "corrupt" };
  if (recordStats.size > BigInt(limits.maxRecordBytes)) return { kind: "unavailable" };
  let finalRoot; let finalSource;
  try { finalRoot = await lstatHead(root); finalSource = await lstatHead(dir); } catch { return { kind: "unavailable" }; }
  if (!sameIdentity(identity(rootStats), identity(finalRoot)) || !sameIdentity(identity(sourceStats), identity(finalSource))) return { kind: "unavailable" };
  return { kind: "ready", metadata: { root: identity(rootStats), rootRealpath, source: identity(sourceStats), names, pointer: pointerRead.text, pointerIdentity: pointerRead.identity, observationId: pointer.observationId, record: identity(recordStats) } };
}

function snapshotWitness(value: unknown): { readonly kind: "ok"; readonly witness: ProposalHeadWitnessV1 } | { readonly kind: "corrupt" | "unsupported" } {
  try {
    if (!value || typeof value !== "object" || Array.isArray(value) || types.isProxy(value)) return { kind: "corrupt" };
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = ["kind", "version", "sourceId", "observationId", "token"];
    if (Object.keys(descriptors).length !== keys.length || keys.some((key) => !Object.hasOwn(descriptors, key) || descriptors[key]?.get || descriptors[key]?.set)) return { kind: "corrupt" };
    const witness = Object.fromEntries(keys.map((key) => [key, descriptors[key]!.value])) as Record<string, unknown>;
    if (witness.kind !== "lookout.proposal-head-witness/v1" || typeof witness.version !== "number") return { kind: "unsupported" };
    if (witness.version !== 1) return { kind: "unsupported" };
    if (!boundedSourceId(witness.sourceId) || typeof witness.observationId !== "string" || !/^[a-f0-9]{64}$/.test(witness.observationId) || typeof witness.token !== "string" || !/^[a-f0-9]{64}$/.test(witness.token)) return { kind: "corrupt" };
    return { kind: "ok", witness: { kind: witness.kind, version: witness.version, sourceId: witness.sourceId, observationId: witness.observationId, token: witness.token } };
  } catch { return { kind: "corrupt" }; }
}

function buildRecord(input: ProposalObservationRecordInput): ObservationStoreResult<StoredProposalObservationV2> {
  try {
  const { observation, check } = input;
  if (!observation || typeof observation.sourceId !== "string" || observation.sourceId === "" || typeof observation.snapshotRef !== "string" || observation.snapshotRef === "" || typeof observation.observedAt !== "string" || observation.observedAt === "" || !Array.isArray(observation.proposals) || observation.proposals.some((proposal) => !validProposal(proposal))) {
    return { ok: false, error: { kind: "invalid-input", message: "Current proposal observation is malformed" } };
  }
  if (!check || check.currentSnapshotRef !== observation.snapshotRef || typeof check.checkedAt !== "string" || (check.resultKind !== "changed" && check.resultKind !== "unchanged-hash") || typeof input.recordedAt !== "string") {
    return { ok: false, error: { kind: "invalid-input", message: "Check anchor must match the current observation snapshot" } };
  }
  const proposals = observation.proposals.map(storedProposal).sort((a, b) => compareCodeUnits(canonical(a), canonical(b)));
  if (observation.incomplete !== undefined && !validIncompleteness(observation.incomplete)) {
    return { ok: false, error: { kind: "invalid-input", message: "Current proposal observation incompleteness is malformed" } };
  }
  if (observation.preparedArtifact !== undefined && !validStoredArtifact(observation.preparedArtifact, observation.snapshotRef)) {
    return { ok: false, error: { kind: "invalid-input", message: "Current proposal observation prepared artifact is malformed" } };
  }
  const body = { version: 2 as const, sourceKey: sourceKey(observation.sourceId), sourceId: observation.sourceId, snapshotRef: observation.snapshotRef, observedAt: observation.observedAt, recordedAt: input.recordedAt, check, proposals, ...(observation.incomplete === undefined ? {} : { incomplete: observation.incomplete }), ...(observation.preparedArtifact === undefined ? {} : { preparedArtifact: observation.preparedArtifact }) };
  try { return { ok: true, value: { ...body, observationId: digest(body) } }; }
  catch (cause) { return { ok: false, error: { kind: "invalid-input", message: "Observation could not be serialized", cause } }; }
  } catch (cause) { return { ok: false, error: { kind: "invalid-input", message: "Current proposal observation could not be inspected", cause } }; }
}

/** A valid Traverse identity for this observation's own snapshot. */
function validStoredArtifact(value: unknown, snapshotRef: string): boolean {
  const checked = validatePreparedArtifact(value);
  return checked.status === "valid" && checked.artifact.sourceSnapshotRef === snapshotRef;
}

/**
 * The proposal as stored and digested. Traverse records `valueNormalization`
 * on in-process proposals only (how the provider spelled a value it rewrote);
 * its portable envelope does not carry it. Dropping it here gives a typed
 * answer and a rewritten answer of the same value the same observationId.
 * Applied on write only: a stored record is verified over the bytes it has.
 */
function storedProposal(proposal: ExtractionProposal): ExtractionProposal {
  const { valueNormalization: _inProcessOnly, ...stored } = proposal;
  return stored;
}

function validProposal(value: unknown): value is ExtractionProposal {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  if (typeof item.fieldPath !== "string" || item.fieldPath === "" || typeof item.extractor !== "string" || item.extractor === "") return false;
  // Confidence is optional; when present it must be a real score. Absence is
  // kept as absence and never replaced by a default.
  if (item.confidence !== undefined && (typeof item.confidence !== "number" || !Number.isFinite(item.confidence))) return false;
  if (item.pathIndices !== undefined && (!Array.isArray(item.pathIndices) || item.pathIndices.some((part) => !Number.isSafeInteger(part) || (part as number) < 0))) return false;
  if (!item.provenance || typeof item.provenance !== "object" || Array.isArray(item.provenance)) return false;
  const provenance = item.provenance as Record<string, unknown>;
  return typeof provenance.locator === "string" && provenance.locator !== "" && typeof provenance.excerpt === "string";
}

function validate(value: unknown, expectedSourceId: string): ObservationStoreResult<StoredProposalObservation> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, error: { kind: "corrupt-state", message: "Stored observation is not an object" } };
  const item = value as Partial<StoredProposalObservation>;
  if ((item.version !== 1 && item.version !== 2) || item.sourceId !== expectedSourceId || item.sourceKey !== sourceKey(expectedSourceId) || typeof item.observationId !== "string" || !/^[a-f0-9]{64}$/.test(item.observationId) || typeof item.snapshotRef !== "string" || item.snapshotRef === "" || typeof item.observedAt !== "string" || item.observedAt === "" || typeof item.recordedAt !== "string" || item.recordedAt === "" || !Array.isArray(item.proposals) || item.proposals.some((proposal) => !validProposal(proposal)) || (item.incomplete !== undefined && !validIncompleteness(item.incomplete)) || (item.preparedArtifact !== undefined && !validStoredArtifact(item.preparedArtifact, item.snapshotRef)) || !item.check || typeof item.check !== "object" || typeof item.check.checkedAt !== "string" || item.check.checkedAt === "" || (item.check.resultKind !== "changed" && item.check.resultKind !== "unchanged-hash") || item.check.currentSnapshotRef !== item.snapshotRef) {
    return { ok: false, error: { kind: "corrupt-state", message: "Stored observation schema or continuity is invalid" } };
  }
  const { observationId, ...body } = item as StoredProposalObservation;
  try {
    if (digest(body) !== observationId) return { ok: false, error: { kind: "corrupt-state", message: "Stored observation digest does not match its body" } };
  } catch (cause) { return { ok: false, error: { kind: "corrupt-state", message: "Stored observation is not serializable", cause } }; }
  return { ok: true, value: item as StoredProposalObservation };
}

async function rejectSymlink(file: string, allowMissing = true): Promise<void> {
  try { if ((await lstat(file)).isSymbolicLink()) throw new Error(`Refusing symbolic link: ${file}`); }
  catch (cause) { if (allowMissing && (cause as NodeJS.ErrnoException).code === "ENOENT") return; throw cause; }
}
async function syncDirectory(dir: string, fault?: () => void): Promise<void> { fault?.(); const handle = await open(dir, "r"); try { await handle.sync(); } finally { await handle.close(); } }
interface AtomicWriteOutcome { readonly renamed: true; readonly durabilityWarning?: string }
async function atomicWrite(file: string, bytes: string, kind: "record" | "pointer", faults?: ObservationStoreFaults): Promise<AtomicWriteOutcome> {
  const temp = `${file}.tmp-${process.pid}-${Math.random().toString(16).slice(2)}`;
  await rejectSymlink(file);
  faults?.beforeTempWrite?.(kind);
  const handle = await open(temp, "wx", 0o600);
  try {
    await handle.writeFile(bytes, "utf8"); faults?.beforeFileSync?.(kind); await handle.sync(); await handle.close(); kind === "record" ? faults?.beforeRecordRename?.() : faults?.beforePointerRename?.(); await rename(temp, file);
    try { await syncDirectory(path.dirname(file), () => faults?.beforeDirectorySync?.(kind)); return { renamed: true }; }
    catch (cause) { return { renamed: true, durabilityWarning: `${kind} rename completed but directory fsync failed: ${cause instanceof Error ? cause.message : String(cause)}` }; }
  }
  catch (error) { await handle.close().catch(() => undefined); await unlink(temp).catch(() => undefined); throw error; }
}

export function createObservationStore(options: CreateObservationStoreOptions = {}): ObservationStore & VerifiedHeadObservationStore {
  const root = path.resolve(options.root ?? path.join(process.cwd(), ".kontourai", "lookout", "observations"));
  async function loadLatest(sourceId: string): Promise<ObservationStoreResult<StoredProposalObservation | null>> {
    try {
      const dir = path.join(root, sourceKey(sourceId));
      await rejectSymlink(root); await rejectSymlink(dir);
      let pointerText: string;
      const pointerPath = path.join(dir, "latest.json");
      try { await rejectSymlink(pointerPath); pointerText = await readFile(pointerPath, "utf8"); }
      catch (cause) { if ((cause as NodeJS.ErrnoException).code === "ENOENT") return { ok: true, value: null }; throw cause; }
      const pointer = JSON.parse(pointerText) as { version?: unknown; sourceId?: unknown; observationId?: unknown };
      if (pointer.version !== 1 || pointer.sourceId !== sourceId || typeof pointer.observationId !== "string" || !/^[a-f0-9]{64}$/.test(pointer.observationId)) return { ok: false, error: { kind: "corrupt-state", message: "Latest pointer is invalid" } };
      const recordPath = path.join(dir, `${pointer.observationId}.json`); await rejectSymlink(recordPath);
      const parsed: unknown = JSON.parse(await readFile(recordPath, "utf8"));
      const checked = validate(parsed, sourceId);
      if (!checked.ok) return checked;
      if (checked.value.observationId !== pointer.observationId) return { ok: false, error: { kind: "corrupt-state", message: "Latest pointer does not match the record" } };
      return checked;
    } catch (cause) { return { ok: false, error: { kind: "io-error", message: "Could not load latest observation", cause } }; }
  }

  async function commit(input: ProposalObservationRecordInput, expectedPriorId: string | null): Promise<ObservationStoreResult<StoredProposalObservation>> {
    // Snapshot the exact bytes before yielding. JSON can turn holes in an
    // index array into nulls, and the caller still owns the input objects.
    // A successful commit must leave a record the same reader can load.
    let recordBytes: string;
    let record: StoredProposalObservation;
    try {
      options.faults?.beforeSerialize?.();
      const made = buildRecord(input);
      if (!made.ok) return made;
      recordBytes = canonical(made.value);
      const checked = validate(JSON.parse(recordBytes), made.value.sourceId);
      if (!checked.ok) {
        return { ok: false, error: { kind: "invalid-input", message: "Serialized observation failed validation" } };
      }
      record = checked.value;
    } catch (cause) {
      return { ok: false, error: { kind: "invalid-input", message: "Observation serialization failed", cause } };
    }
    const dir = path.join(root, record.sourceKey); const lockPath = path.join(dir, ".lock");
    try { await rejectSymlink(root); await mkdir(root, { recursive: true }); await rejectSymlink(root, false); await rejectSymlink(dir); await mkdir(dir, { recursive: true }); await rejectSymlink(dir, false); await rejectSymlink(lockPath); }
    catch (cause) { return { ok: false, error: { kind: "io-error", message: "Could not prepare observation directory", cause } }; }
    let lock;
    try { lock = await open(lockPath, "wx", 0o600); }
    catch (cause) { return (cause as NodeJS.ErrnoException).code === "EEXIST" ? { ok: false, error: { kind: "continuity-conflict", message: "Another writer holds the source lock", cause } } : { ok: false, error: { kind: "io-error", message: "Could not acquire source lock", cause } }; }
    const recordPath = path.join(dir, `${record.observationId}.json`); let createdRecord = false; let pointerCommitted = false;
    try {
      const current = await loadLatest(record.sourceId);
      if (!current.ok) return current;
      if ((current.value?.observationId ?? null) !== expectedPriorId) return { ok: false, error: { kind: "continuity-conflict", message: "Latest observation changed before commit" } };
      try { await rejectSymlink(recordPath); const existing = await readFile(recordPath, "utf8"); if (existing !== recordBytes) return { ok: false, error: { kind: "corrupt-state", message: "Digest-addressed record already exists with different bytes" } }; }
      catch (cause) {
        if ((cause as NodeJS.ErrnoException).code !== "ENOENT") throw cause;
        const installed = await atomicWrite(recordPath, recordBytes, "record", options.faults); createdRecord = installed.renamed;
        if (installed.durabilityWarning) { await rm(recordPath, { force: true }); await syncDirectory(dir); createdRecord = false; return { ok: false, error: { kind: "io-error", message: installed.durabilityWarning } }; }
      }
      const pointer = await atomicWrite(path.join(dir, "latest.json"), canonical({ version: 1, sourceId: record.sourceId, observationId: record.observationId }), "pointer", options.faults); pointerCommitted = pointer.renamed;
      const warnings: string[] = pointer.durabilityWarning ? [pointer.durabilityWarning] : [];
      try {
        options.faults?.beforePrune?.();
        const records = (await readdir(dir)).filter((name) => /^[a-f0-9]{64}\.json$/.test(name));
        const inspected = await Promise.all(records.map(async (name) => ({ name, text: await readFile(path.join(dir, name), "utf8") })));
        const valid = inspected.map(({ name, text }) => { try { const checked = validate(JSON.parse(text), record.sourceId); return checked.ok ? { name, recordedAt: checked.value.recordedAt, id: checked.value.observationId } : null; } catch { return null; } }).filter((item): item is { name: string; recordedAt: string; id: string } => item !== null);
        const preserve = new Set([record.observationId, expectedPriorId].filter((item): item is string => item !== null));
        const extras = valid.filter((item) => !preserve.has(item.id)).sort((a, b) => compareCodeUnits(b.recordedAt, a.recordedAt) || compareCodeUnits(b.id, a.id));
        await Promise.all(extras.map((item) => rm(path.join(dir, item.name), { force: true })));
      } catch (cause) { warnings.push(`Observation committed but retention cleanup failed: ${cause instanceof Error ? cause.message : String(cause)}`); }
      return { ok: true, value: record, ...(warnings.length ? { warnings } : {}) };
    } catch (cause) {
      if (createdRecord && !pointerCommitted) await rm(recordPath, { force: true }).catch(() => undefined);
      return { ok: false, error: { kind: "io-error", message: "Could not commit observation", cause } };
    } finally { await lock.close().catch(() => undefined); await rm(lockPath, { force: true }).catch(() => undefined); }
  }

  async function readVerifiedHead(sourceId: string, suppliedLimits?: VerifiedHeadLimits): Promise<VerifiedHeadRead> {
    const limits = resolveHeadLimits(suppliedLimits);
    if (limits === null) return { kind: "unsupported" };
    const before = await inspectHead(root, sourceId, limits);
    if (before.kind !== "ready") return before;
    // This is the only body read in the witness API. It reuses the concrete store's
    // authenticated record validator and is bracketed by metadata fences below.
    options.faults?.beforeHeadStrongLoad?.();
    options.faults?.beforeHeadRecordRead?.();
    const record = await boundedText(path.join(root, sourceKey(sourceId), `${before.metadata.observationId}.json`), limits.maxRecordBytes);
    if (record.kind !== "ok") return record;
    let loaded: ObservationStoreResult<StoredProposalObservation>;
    try { loaded = validate(JSON.parse(record.text), sourceId); }
    catch { return { kind: "corrupt" }; }
    if (!loaded.ok || loaded.value.observationId !== before.metadata.observationId) return { kind: "corrupt" };
    options.faults?.beforeHeadAfterFence?.();
    const after = await inspectHead(root, sourceId, limits);
    if (after.kind !== "ready") return after;
    if (canonical(before.metadata) !== canonical(after.metadata)) return { kind: "unavailable" };
    const token = headToken(before.metadata.rootRealpath, sourceId, before.metadata);
    return { kind: "verified", sourceId, observationId: loaded.value.observationId, snapshotRef: loaded.value.snapshotRef, witness: { kind: "lookout.proposal-head-witness/v1", version: 1, sourceId, observationId: loaded.value.observationId, token } };
  }

  async function compareHeadWitness(witness: ProposalHeadWitnessV1, suppliedLimits?: VerifiedHeadLimits): Promise<HeadWitnessComparison> {
    const captured = snapshotWitness(witness);
    if (captured.kind !== "ok") return captured;
    const limits = resolveHeadLimits(suppliedLimits);
    if (limits === null) return { kind: "unsupported" };
    const inspected = await inspectHead(root, captured.witness.sourceId, limits);
    if (inspected.kind !== "ready") return inspected;
    if (inspected.metadata.observationId !== captured.witness.observationId) return { kind: "changed" };
    return headToken(inspected.metadata.rootRealpath, captured.witness.sourceId, inspected.metadata) === captured.witness.token
      ? { kind: "matches", sourceId: captured.witness.sourceId, observationId: captured.witness.observationId }
      : { kind: "changed" };
  }
  return { loadLatest, commit, readVerifiedHead, compareHeadWitness };
}
