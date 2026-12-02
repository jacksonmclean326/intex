import db from '..';
import { userTable } from '../schema/user';
import { pageTable } from '../schema/core';
import { deleteAll } from './delete';
import { defineOptions } from './types';
import {
  ABOUT_PAGE_CONTENT_ORDER,
  ABOUT_PAGE_ROUTE,
  DEFAULT_ABOUT_PAGE_CONTENT,
} from '../../shared/about-page';

export const options = defineOptions({});

export async function seed(): Promise<void> {
  await deleteAll();

  await db
    .insert(pageTable)
    .values({
      route: ABOUT_PAGE_ROUTE,
      order: ABOUT_PAGE_CONTENT_ORDER,
      text: JSON.stringify(DEFAULT_ABOUT_PAGE_CONTENT),
    })
    .onConflictDoUpdate({
      target: [pageTable.route, pageTable.order],
      set: { text: JSON.stringify(DEFAULT_ABOUT_PAGE_CONTENT) },
    });

  await db.insert(userTable).values({
    firstName: 'Jane',
    lastName: 'Doe',
    roles: ['admin'],
    cognitoSub: '1',
    email: 'jane.doe@email.com',
  });

  await db.insert(userTable).values({
    firstName: 'Billy',
    lastName: 'Joe',
    roles: ['field_operator'],
    cognitoSub: '2',
    email: 'billy.joe@email.com',
  });
}
