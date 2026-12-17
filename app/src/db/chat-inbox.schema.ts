import { index, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './schema';

export const chatChannelEnum = pgEnum('chat_channel', ['LINE', 'WEB']);
export const chatModeEnum = pgEnum('chat_mode', ['BOT', 'HUMAN']);
export const chatSenderEnum = pgEnum('chat_sender', ['CUSTOMER', 'BOT', 'ADMIN']);

/** ห้องแชทลูกค้า Unified Inbox (LINE OA + Web Chat) พร้อมโหมด BOT / HUMAN handoff */
export const chatThreads = pgTable(
  'chat_threads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    channel: chatChannelEnum('channel').notNull(),
    externalId: text('external_id').notNull(),
    userId: uuid('user_id').references(() => users.id),
    customerName: text('customer_name').notNull(),
    mode: chatModeEnum('mode').notNull().default('BOT'),
    assignedAdminId: uuid('assigned_admin_id').references(() => users.id),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('chat_threads_channel_external_uq').on(t.channel, t.externalId),
    index('chat_threads_last_msg_idx').on(t.lastMessageAt),
  ],
);

/** ข้อความในห้องแชท Unified Inbox (CUSTOMER / BOT / ADMIN) */
export const chatMessages = pgTable(
  'chat_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    threadId: uuid('thread_id')
      .notNull()
      .references(() => chatThreads.id, { onDelete: 'cascade' }),
    sender: chatSenderEnum('sender').notNull(),
    content: text('content').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('chat_messages_thread_created_idx').on(t.threadId, t.createdAt)],
);

export type ChatThreadRow = typeof chatThreads.$inferSelect;
export type ChatMessageRow = typeof chatMessages.$inferSelect;
