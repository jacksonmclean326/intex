import db from '..';
import { userTable } from '../schema/user';
import { deleteAll } from './delete';
import { defineOptions } from './types';

export const options = defineOptions({});

export async function seed(): Promise<void> {
  await deleteAll();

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
