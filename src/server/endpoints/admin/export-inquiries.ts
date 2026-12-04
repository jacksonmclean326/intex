// Exports the currently requested inquiry data as a safe CSV download.
import type { RouteHandlerMethod } from 'fastify';
import {
  inquiryFiltersSchema,
  matchesInquiryFilters,
} from '../../../shared/inquiry-filters';
import { listAdminInquiries } from '../../api/admin/list-inquiries';
import { recordAudit } from '../../services/system/audit/audit';

type Inquiry = Awaited<ReturnType<typeof listAdminInquiries>>[number];

const columns: [keyof Inquiry, string][] = [
  ['id', 'ID'],
  ['createdAt', 'Received at (UTC)'],
  ['updatedAt', 'Updated at (UTC)'],
  ['type', 'Inquiry type'],
  ['name', 'Name'],
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['organization', 'Organization'],
  ['role', 'Contact role'],
  ['country', 'Country'],
  ['state', 'State or province'],
  ['pillar', 'Pillars'],
  ['typeOfSupport', 'Support types'],
  ['givingRange', 'Giving frequency'],
  ['university', 'University'],
  ['program', 'Program'],
  ['message', 'Message'],
  ['newsletter_opt_in', 'Newsletter opt-in'],
  ['consent_to_contact', 'Consent to contact'],
  ['status', 'Status'],
  ['note', 'Internal notes'],
  ['isSpam', 'Spam flag'],
  ['sourcePage', 'Source page'],
  ['overdue', 'Overdue'],
];

function csvCell(value: Inquiry[keyof Inquiry]): string {
  const text =
    value instanceof Date
      ? value.toISOString()
      : Array.isArray(value)
        ? value.join(' | ')
        : String(value ?? '');
  // Quoting handles CSV syntax; the apostrophe prevents spreadsheet formula evaluation.
  const safeText =
    /^[=+@－＋＝＠-]/u.test(text.trimStart()) ||
    ['\t', '\r', '\n'].some(char => text.startsWith(char))
      ? "'" + text
      : text;
  return '"' + safeText.replaceAll('"', '""') + '"';
}

export const exportInquiriesHandler: RouteHandlerMethod = async (
  req,
  reply
) => {
  const filters = inquiryFiltersSchema.safeParse(req.body);
  if (!filters.success) {
    return reply.code(400).send('Invalid inquiry filters.');
  }

  const user = req.user;
  if (!user) {
    return reply.code(401).send('Unauthorized');
  }

  const rows = await listAdminInquiries();
  const lines = [columns.map(([, label]) => csvCell(label)).join(',')];
  for (const row of rows) {
    if (matchesInquiryFilters(row, filters.data)) {
      lines.push(columns.map(([key]) => csvCell(row[key])).join(','));
    }
  }

  // Contact details only leave the site once the export is on record: if the
  // audit entry cannot be saved, the download is refused.
  const { search, email, year, type, status } = filters.data;
  const recorded = await recordAudit({
    actor: user,
    action: 'inquiries.export',
    details: {
      year,
      rowCount: lines.length - 1,
      ...(type ? { type } : {}),
      ...(status ? { status } : {}),
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(email.trim() ? { email: email.trim() } : {}),
    },
  });
  if (!recorded) {
    return reply
      .code(503)
      .send('The export could not be recorded. Try again shortly.');
  }

  return reply
    .header('Cache-Control', 'no-store')
    .header('Content-Disposition', 'attachment; filename="inquiries.csv"')
    .type('text/csv; charset=utf-8')
    .send('\uFEFF' + lines.join('\r\n') + '\r\n');
};
