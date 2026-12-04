// Shared audit log types and labels, used by the server and the admin page.
// Kept free of imports so the browser bundle can use these helpers directly.

/**
 * Extra context stored with an audit entry. It only ever holds non-personal
 * values such as a status, a role list, or export filters, never form content.
 */
export type AuditDetails = Record<string, string | number | string[]>;

function humanize(word: string): string {
  const spaced = word.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Turns an action such as 'admin.fieldReports.review' into 'Field reports › Review'. */
export function auditActionLabel(action: string): string {
  const parts = action.split('.').filter(Boolean);
  const visible =
    parts[0] === 'admin' && parts.length > 1 ? parts.slice(1) : parts;
  return visible.map(humanize).join(' › ');
}

/** Formats stored details as one readable line, for example 'Status: approved'. */
export function auditDetailsText(details: AuditDetails | null): string {
  if (!details) return '';
  return Object.entries(details)
    .map(
      ([key, value]) =>
        `${humanize(key)}: ${Array.isArray(value) ? value.join(', ') || 'none' : value}`
    )
    .join(' · ');
}
