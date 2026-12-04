// The database enums are built from these lists. Keep this file free of
// imports so the browser can check access names without loading Drizzle.
export const ROLES = ['admin', 'field_operator'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'manage_inquiries',
  'approve_field_changes',
  'make_field_changes',
  'edit_pages',
  'manage_users',
  'manage_newsletter',
] as const;
export type Permission = (typeof PERMISSIONS)[number];
