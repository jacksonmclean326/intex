// Database enum values that are also used by the app’s shared types.
import { pgEnum } from 'drizzle-orm/pg-core';

export const pillarEnum = pgEnum('pillar', [
  'education',
  'basic_human_needs',
  'job_creation',
]);
export type Pillar = (typeof pillarEnum.enumValues)[number];

export const inquiryTypeEnum = pgEnum('inquiry_type', [
  'donor',
  'funder',
  'university',
  'business',
  'volunter_or_mentor',
  'other',
]);
export type InquiryType = (typeof inquiryTypeEnum.enumValues)[number];

export const supportTypeEnum = pgEnum('support_type', [
  'funding',
  'student_projects',
  'mentoring',
  'expertise',
  'in_kind',
  'other',
]);
export type SupportType = (typeof supportTypeEnum.enumValues)[number];

export const entryTypeEnum = pgEnum('entry_type', [
  'visit',
  'people_served',
  'business_metrics',
  'story',
]);
export type EntryType = (typeof entryTypeEnum.enumValues)[number];

export const givingRangeEnum = pgEnum('giving_range', [
  'one_time',
  'monthly',
  'yearly',
]);
export type GivingRange = (typeof givingRangeEnum.enumValues)[number];

export const statusEnum = pgEnum('status', [
  'pending',
  'contacted',
  'spam-no-contact',
]);
export type Status = (typeof statusEnum.enumValues)[number];

export const reviewstatusEnum = pgEnum('review_status', [
  'pending',
  'approved',
  'rejected',
]);
export type ReviewStatus = (typeof reviewstatusEnum.enumValues)[number];

export const fieldConsentScopeEnum = pgEnum('field_consent_scope', [
  'report',
  'story',
  'photo',
]);

export const donationFrequencyEnum = pgEnum('donation_frequency', [
  'one_time',
  'monthly',
]);
export type DonationFrequency =
  (typeof donationFrequencyEnum.enumValues)[number];
