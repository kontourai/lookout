export type ReadOutcome = "changed" | "unchanged" | "empty" | "shell" | "error";
export interface ReadSample {
  /** Include configuration and source identity. */
  key: string;
  /** Independent request identity, shared by consumers of the same result. */
  attempt: string;
  outcome: ReadOutcome;
}

/** Describe a consecutive run of comparable observations, newest first.
 * A configuration change or contradictory duplicate ends the streak.
 * No checks are initiated and no schedule or access policy is changed. */
export function readPattern(history: readonly ReadSample[], key: string) {
  const attempts = new Map<string, ReadOutcome>();
  if (key.trim()) for (const sample of history) {
    if (sample.key !== key || !sample.attempt.trim()) break;
    const previous = attempts.get(sample.attempt);
    if (previous && previous !== sample.outcome) {
      // Do not count an ambiguous operation or anything older.
      for (const id of [...attempts.keys()].reverse()) {
        attempts.delete(id);
        if (id === sample.attempt) break;
      }
      break;
    }
    attempts.set(sample.attempt,sample.outcome);
  }
  const outcomes = [...attempts.values()];
  const outcome = outcomes[0] ?? null;
  let streak = 0;
  for (const value of outcomes) {
    if (value !== outcome) break;
    streak++;
  }
  return { outcome, streak, repeated: streak >= 2 };
}
