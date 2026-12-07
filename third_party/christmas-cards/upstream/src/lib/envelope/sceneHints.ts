import type { SealStage } from "./sealPress";

export type EnvelopeMode = "seal" | "transit" | "open";

interface HintState {
  mode: EnvelopeMode;
  stage: SealStage;
  /** The sequence has reached the moment the seal can be touched. */
  ready: boolean;
  /** e.g. "December 24"; the envelope itself carries no postmark any more. */
  deliverLabel: string | null;
}

/** The one line of help under the envelope, or null for none. */
export function envelopeHint({ mode, stage, ready, deliverLabel }: HintState): string | null {
  if (mode === "transit") return deliverLabel ? `This letter is on its way — arriving ${deliverLabel}` : "This letter is on its way";
  if (!ready) return null;
  if (mode === "seal") return stage === "idle" ? "Press and hold the wax for a second to seal it" : null;
  return stage === "sealed" ? "Tap the wax seal to open this letter" : null;
}
