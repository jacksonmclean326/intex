// Database helpers for safely building common query filters.
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');
