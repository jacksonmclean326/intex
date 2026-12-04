// The send log keeps a record of newsletters that were delivered.
import { index, snakeCase, timestamp, uuid } from 'drizzle-orm/pg-core';
import { tableDefault } from './default';
import { userTable } from './user';

export const newsletterSendTable = snakeCase.table(
  'newsletter_send',
  {
    ...tableDefault,
    sentAt: timestamp({ precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
    sentBy: uuid().references(() => userTable.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
  },
  table => [index('newsletter_send_sent_at_index').on(table.sentAt)]
);
