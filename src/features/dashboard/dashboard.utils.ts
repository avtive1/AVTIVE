export type ProfileCompletionInput = {
  fullName: string;
  title: string;
  organization: string;
  about: string;
  avatarUrl: string | null;
  linksCount: number;
};

/**
 * Calculates genuine percentage of populated profile fields without inventing completion.
 */
export function calculateProfileCompletion(
  input: ProfileCompletionInput
): number {
  const checks = [
    Boolean(input.fullName.trim()),
    Boolean(input.title.trim()),
    Boolean(input.organization.trim()),
    Boolean(input.about.trim()),
    Boolean(input.avatarUrl?.trim()),
    input.linksCount > 0,
  ];
  const completed = checks.filter(Boolean).length;
  return Math.round((completed / checks.length) * 100);
}
