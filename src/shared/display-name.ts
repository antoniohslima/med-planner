export function displayNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  return (
    local
      .split(/[.\\-_+]/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ') || 'Estudante'
  );
}

export function storedDisplayName(
  stored: string | null | undefined,
): string | null {
  const trimmed = stored?.trim();
  return trimmed ? trimmed : null;
}

export function resolveDisplayName(
  stored: string | null | undefined,
  email: string,
): string {
  return storedDisplayName(stored) ?? displayNameFromEmail(email);
}
