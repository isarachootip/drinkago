import { z } from 'zod';
import { requestJson } from './role-api';

export const inboxThreadSummarySchema = z.object({
  id: z.string(),
  channel: z.enum(['LINE', 'WEB']),
  externalId: z.string(),
  customerName: z.string(),
  mode: z.enum(['BOT', 'HUMAN']),
  lastMessageAt: z.string(),
  lastMessage: z.string(),
  userPhone: z.string().nullable(),
});

export const inboxThreadDetailSchema = z.object({
  id: z.string(),
  channel: z.enum(['LINE', 'WEB']),
  externalId: z.string(),
  customerName: z.string(),
  mode: z.enum(['BOT', 'HUMAN']),
  lastMessageAt: z.string(),
  messages: z.array(
    z.object({
      id: z.string(),
      sender: z.enum(['CUSTOMER', 'BOT', 'ADMIN']),
      content: z.string(),
      createdAt: z.string(),
    }),
  ),
  customer: z
    .object({
      id: z.string(),
      name: z.string(),
      phone: z.string().nullable(),
      bagBalance: z.number(),
      orders: z.array(
        z.object({
          id: z.string(),
          code: z.string(),
          status: z.string(),
          totalSatang: z.number(),
          createdAt: z.string(),
        }),
      ),
    })
    .nullable(),
});

export type InboxThreadSummary = z.infer<typeof inboxThreadSummarySchema>;
export type InboxThreadDetail = z.infer<typeof inboxThreadDetailSchema>;

export const chatInboxApi = {
  listThreads: async (user = 'dev-admin'): Promise<InboxThreadSummary[]> =>
    z.array(inboxThreadSummarySchema).parse(
      await requestJson('/admin/inbox', { useStaffToken: true, userOverride: user }),
    ),

  getDetail: async (threadId: string, user = 'dev-admin'): Promise<InboxThreadDetail> =>
    inboxThreadDetailSchema.parse(
      await requestJson(`/admin/inbox/${encodeURIComponent(threadId)}`, { useStaffToken: true, userOverride: user }),
    ),

  sendReply: async (threadId: string, content: string, user = 'dev-admin') =>
    requestJson<{ id: string; pushedToLine: boolean }>(`/admin/inbox/${encodeURIComponent(threadId)}/reply`, {
      method: 'POST',
      body: { content },
      useStaffToken: true,
      userOverride: user,
    }),

  setMode: async (threadId: string, mode: 'BOT' | 'HUMAN', user = 'dev-admin') =>
    requestJson<{ id: string; mode: 'BOT' | 'HUMAN' }>(`/admin/inbox/${encodeURIComponent(threadId)}/mode`, {
      method: 'PATCH',
      body: { mode },
      useStaffToken: true,
      userOverride: user,
    }),
};
