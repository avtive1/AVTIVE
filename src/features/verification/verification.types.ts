export type VerificationMethod =
  | "cnic"
  | "passport"
  | "selfie"
  | "address_proof"
  | "linkedin"
  | "composite";

export type VerificationStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "rejected"
  | "resubmission_required";

export type IdentityVerificationRecord = {
  id: string;
  method: VerificationMethod;
  hasDocumentFront: boolean;
  hasDocumentBack: boolean;
  hasSelfie: boolean;
  hasAddressProof: boolean;
  linkedinUrl: string | null;
  submissionNotes: string | null;
  status: VerificationStatus;
  reviewerNotes: string | null;
  submittedAt: string;
  reviewedAt: string | null;
};

export const VERIFICATION_METHODS: {
  id: VerificationMethod;
  label: string;
  description: string;
}[] = [
  {
    id: "cnic",
    label: "National ID / CNIC",
    description: "Upload front (and optional back) of a government-issued national ID card.",
  },
  {
    id: "passport",
    label: "Passport",
    description: "Upload the photo identification page of a valid passport.",
  },
  {
    id: "composite",
    label: "Full Verification Bundle (ID + Selfie + Address)",
    description: "Submit ID, live selfie photo, address proof, and optional LinkedIn URL together.",
  },
  {
    id: "address_proof",
    label: "Address Proof",
    description: "Upload a recent utility bill or bank statement showing your name and address.",
  },
  {
    id: "linkedin",
    label: "Email + LinkedIn Identity",
    description: "Submit your verified business LinkedIn profile URL alongside your verified Avtive email.",
  },
];
