export function isAdminEmail(value: unknown) {
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  if (!normalized) return false;

  return adminEmails().includes(normalized);
}

function adminEmails() {
  return (process.env.ADMIN_EMAILS || process.env.NEXT_PUBLIC_ADMIN_EMAILS || "admin@fondue.local")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}
