// Demo staff accounts and sample inquiries used by the development seed.
import type { inquiryTable } from '../schema/core';
import type { userTable } from '../schema/user';

export const fieldOperatorSubject = '2';
export const adminSubject = '1';

export const users: (typeof userTable.$inferInsert)[] = [
  {
    firstName: 'Jane',
    lastName: 'Doe',
    roles: ['admin'],
    cognitoSub: adminSubject,
    email: 'jane.doe@email.com',
  },
  {
    firstName: 'Billy',
    lastName: 'Joe',
    roles: ['field_operator'],
    cognitoSub: fieldOperatorSubject,
    email: 'billy.joe@email.com',
  },
  {
    firstName: 'Morgan',
    lastName: 'Lee',
    roles: ['admin'],
    cognitoSub: 'seed-admin',
    email: 'morgan.lee@example.com',
  },
  {
    firstName: 'Jordan',
    lastName: 'Rivera',
    roles: ['field_operator'],
    permissions: ['manage_inquiries'],
    cognitoSub: 'seed-field-operator',
    email: 'jordan.rivera@example.com',
  },
];

export const inquiries: (typeof inquiryTable.$inferInsert)[] = [
  {
    id: 'd4702408-3982-426a-babb-73e97d6105b3',
    type: 'donor',
    name: 'Avery Brooks',
    email: 'avery.brooks@example.com',
    country: 'US',
    state: 'UT',
    pillar: ['education'],
    typeOfSupport: ['funding'],
    givingRange: 'monthly',
    message: 'Could you share how monthly donations support school supplies?',
    consent_to_contact: true,
    newsletter_opt_in: true,
    status: 'pending',
    sourcePage: '/get-involved',
    createdAt: new Date('2026-11-18T18:00:00Z'),
  },
  {
    id: 'bfe31595-dfb3-41c8-8159-4852154e3b9d',
    type: 'university',
    name: 'Sam Patel',
    email: 'sam.patel@example.com',
    university: 'Example University',
    program: 'Information Systems',
    country: 'US',
    state: 'UT',
    pillar: ['education', 'job_creation'],
    typeOfSupport: ['student_projects', 'expertise'],
    message:
      'Our capstone team would like to discuss a project for the next term.',
    consent_to_contact: true,
    status: 'contacted',
    note: 'Replied with project options and asked for the term dates.',
    sourcePage: '/contact',
    createdAt: new Date('2026-11-21T20:00:00Z'),
  },
  {
    id: '2107a38d-0cd8-43f9-b5e5-823aa34c5526',
    type: 'business',
    name: 'Riley Chen',
    email: 'riley.chen@example.com',
    organization: 'Example Supply Co.',
    role: 'Operations coordinator',
    country: 'SB',
    state: 'Guadalcanal',
    pillar: ['basic_human_needs'],
    typeOfSupport: ['in_kind'],
    message:
      'We have spare water fittings. Can you share the specifications needed for the next installation?',
    consent_to_contact: true,
    status: 'pending',
    sourcePage: '/get-involved',
    createdAt: new Date('2026-11-25T02:00:00Z'),
  },
  {
    id: 'e6b468b2-8cb1-4c9c-a0dc-4d0bca31433d',
    type: 'other',
    name: 'Example Vendor',
    email: 'vendor@example.com',
    country: 'US',
    state: 'CA',
    message:
      'This sample is an unsolicited sales pitch for a marketing service.',
    status: 'spam-no-contact',
    isSpam: true,
    note: 'Sample spam record. No reply sent.',
    sourcePage: '/contact',
    createdAt: new Date('2026-11-28T16:00:00Z'),
  },
];
