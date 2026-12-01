// fhss-synced-file

import { expect, test } from '@playwright/test';
import { seed } from '../src/db/seed/seed';

test('Seed Database', async () => {
  await seed();
});

test('Ping services', async ({ request }) => {
  const res = await request.get(`/sys/ready`);
  expect(res.ok()).toBeTruthy();
});
