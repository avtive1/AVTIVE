export type CommitmentResponsibleParty = "self" | "counterparty" | "unassigned";

export type CommitmentAssignmentInput = {
  ownerUserId: string;
  counterpartyUserId: string | null;
  responsibleParty: CommitmentResponsibleParty;
};

export type CommitmentAssignmentResult = {
  assignedToUserId: string | null;
  shouldCreateReminder: boolean;
  reason: string;
};

/**
 * Resolves who receives an automatic reminder for an AI-detected meeting commitment
 * strictly following AVTIVE V1 Blueprint Section 14 (REM.01–REM.06):
 *
 * 1. If the meeting counterparty is NOT a confirmed Avtive user (`counterpartyUserId === null`):
 *    - Only commitments owned by `"self"` create a reminder for the workspace user (`ownerUserId`).
 *    - `"counterparty"` commitments are saved for tracking only and MUST NOT be misassigned to the owner.
 * 2. If the meeting counterparty IS a confirmed Avtive user (`counterpartyUserId !== null`):
 *    - `"self"` commitments assign a reminder to `ownerUserId`.
 *    - `"counterparty"` commitments assign a reminder to `counterpartyUserId`.
 * 3. `"unassigned"` commitments remain unassigned (`shouldCreateReminder: false`) until a user assigns them.
 */
export function resolveCommitmentAssignment(
  input: CommitmentAssignmentInput
): CommitmentAssignmentResult {
  const { ownerUserId, counterpartyUserId, responsibleParty } = input;

  if (responsibleParty === "self") {
    return {
      assignedToUserId: ownerUserId,
      shouldCreateReminder: true,
      reason: "Assigned to meeting owner.",
    };
  }

  if (responsibleParty === "counterparty") {
    if (counterpartyUserId && counterpartyUserId !== ownerUserId) {
      return {
        assignedToUserId: counterpartyUserId,
        shouldCreateReminder: true,
        reason: "Assigned to confirmed Avtive counterparty.",
      };
    }
    return {
      assignedToUserId: null,
      shouldCreateReminder: false,
      reason:
        "Counterparty is not a matched Avtive user; saved as a tracked commitment without assigning a reminder to you.",
    };
  }

  return {
    assignedToUserId: null,
    shouldCreateReminder: false,
    reason: "Unassigned commitment; assign a responsible party to schedule a reminder.",
  };
}
