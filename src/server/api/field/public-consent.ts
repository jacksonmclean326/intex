// These SQL checks keep withdrawn or replaced field content off public pages.
import { sql } from 'drizzle-orm';
import { fieldEntryTable } from '../../../db/schema/project';
import { photoTable } from '../../../db/schema/core';

export function publishableFieldEntry() {
  return sql`NOT EXISTS (SELECT 1 FROM field_consent consent
    WHERE consent.field_entry_id = ${fieldEntryTable.id}
    AND consent.scope IN ('report', 'story') AND consent.withdrawn_at IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM field_entry replacement
    WHERE replacement.replaces_entry_id = ${fieldEntryTable.id}
    AND replacement.review_status = 'approved')`;
}

export function publishableFieldPhoto() {
  return sql`NOT EXISTS (SELECT 1 FROM field_consent consent
    WHERE consent.photo_file_key = ${photoTable.fileKey} AND consent.withdrawn_at IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM field_entry_photo attached
    JOIN field_consent consent ON consent.field_entry_id = attached.field_entry_id
    WHERE attached.photo_file_key = ${photoTable.fileKey}
    AND consent.scope = 'report' AND consent.withdrawn_at IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM field_entry_photo attached
    JOIN field_entry replacement ON replacement.replaces_entry_id = attached.field_entry_id
    WHERE attached.photo_file_key = ${photoTable.fileKey}
    AND replacement.review_status = 'approved')`;
}
