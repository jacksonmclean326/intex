// Inquiry filters use the same accepted values in the table and API.
import { z } from 'zod';
import { inquiryTypeEnum, statusEnum } from '../db/schema/enum';
import { matchesSearch } from './admin-search';

export const inquiryFiltersSchema = z.object({
  search: z.string(),
  email: z.string(),
  year: z.number().int(),
  type: z.union([z.literal(''), z.enum(inquiryTypeEnum.enumValues)]),
  status: z.union([z.literal(''), z.enum(statusEnum.enumValues)]),
});

export type InquiryFilters = z.infer<typeof inquiryFiltersSchema>;

type SearchableInquiry = {
  name: string;
  email: string;
  organization: string | null;
  message: string;
  type: InquiryFilters['type'];
  status: InquiryFilters['status'];
  createdAt: Date;
};

export function matchesInquiryFilters(
  row: SearchableInquiry,
  filters: InquiryFilters
): boolean {
  const { search, email, type, status, year } = filters;
  return (
    row.createdAt.getFullYear() === year &&
    (!type || row.type === type) &&
    (!status || row.status === status) &&
    matchesSearch(email, row.email) &&
    matchesSearch(search, row.name, row.email, row.organization, row.message)
  );
}
