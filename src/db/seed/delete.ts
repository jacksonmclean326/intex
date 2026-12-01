import db from '..';
import { userTable } from '../schema/user';

export async function deleteAll() {
  await db.delete(userTable);
}
