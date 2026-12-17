export const inboxTh = {
  adminTabInbox: 'กล่องข้อความ (Inbox)',
  inboxTitle: 'Unified Inbox (LINE OA + Web Chat)',
  inboxSubtitle: 'ดูประวัติแชทลูกค้า ตอบกลับเข้า LINE OA ทันที และสลับโหมด BOT / HUMAN',
  inboxThreadsCount: 'ห้องแชททั้งหมด ({count})',
  inboxEmptyThreads: 'ยังไม่มีข้อความแชทเข้าจากลูกค้า',
  inboxSelectHint: 'เลือกห้องแชททางซ้ายเพื่อดูบทสนทนา',
  inboxTakeOverBtn: 'รับช่วงต่อ (HUMAN)',
  inboxReturnBotBtn: 'คืนให้บอท (BOT)',
  inboxReplyPlaceholder: 'พิมพ์ข้อความตอบกลับลูกค้า (ส่งเข้า LINE ทันที)...',
  inboxSendBtn: 'ส่ง',
  inboxRecentOrders: 'ออเดอร์ล่าสุดของลูกค้า',
  inboxLoadFailed: 'โหลดกล่องข้อความไม่สำเร็จ',
  inboxSendFailed: 'ส่งข้อความไม่สำเร็จ',
  inboxRepliedLineOk: 'ส่งข้อความตอบกลับเข้าแชท LINE ลูกค้าเรียบร้อย',
  inboxRepliedOk: 'บันทึกข้อความตอบกลับเรียบร้อย',
  inboxModeHumanMsg: 'สลับเป็นโหมดแอดมิน (HUMAN) — บอทหยุดตอบอัตโนมัติชั่วคราว',
  inboxModeBotMsg: 'คืนการดูแลให้บอท (BOT) เรียบร้อยแล้ว',
} as const;

export type InboxTranslationKey = keyof typeof inboxTh;
type InboxDict = Record<InboxTranslationKey, string>;

const inboxEn: InboxDict = {
  adminTabInbox: 'Unified Inbox',
  inboxTitle: 'Unified Inbox (LINE OA + Web Chat)',
  inboxSubtitle: 'View customer chats, reply directly to LINE OA, and switch BOT / HUMAN mode',
  inboxThreadsCount: 'All Threads ({count})',
  inboxEmptyThreads: 'No customer chat threads yet',
  inboxSelectHint: 'Select a chat thread to view messages',
  inboxTakeOverBtn: 'Take Over (HUMAN)',
  inboxReturnBotBtn: 'Return to Bot (BOT)',
  inboxReplyPlaceholder: 'Reply to customer (pushes to LINE immediately)...',
  inboxSendBtn: 'Send',
  inboxRecentOrders: 'Recent Orders',
  inboxLoadFailed: 'Failed to load inbox',
  inboxSendFailed: 'Failed to send reply',
  inboxRepliedLineOk: 'Reply sent directly to customer LINE chat',
  inboxRepliedOk: 'Reply saved',
  inboxModeHumanMsg: 'Switched to HUMAN mode — bot paused',
  inboxModeBotMsg: 'Returned thread to BOT mode',
};

const mk = (o: Partial<InboxDict>): InboxDict => ({ ...inboxEn, ...o });

export const INBOX_LOCALES = {
  th: inboxTh,
  en: inboxEn,
  lo: mk({ adminTabInbox: 'ກ່ອງຂໍ້ຄວາມ (Inbox)', inboxSendBtn: 'ສົ່ງ' }),
  ms: mk({ adminTabInbox: 'Peti Masuk (Inbox)', inboxSendBtn: 'Hantar' }),
  zh: mk({ adminTabInbox: '统一收件箱 (Inbox)', inboxSendBtn: '发送' }),
  ar: mk({ adminTabInbox: 'صندوق الوارد (Inbox)', inboxSendBtn: 'إرسال' }),
  de: mk({ adminTabInbox: 'Posteingang (Inbox)', inboxSendBtn: 'Senden' }),
  he: mk({ adminTabInbox: 'תיבת דואר (Inbox)', inboxSendBtn: 'שלח' }),
  ru: mk({ adminTabInbox: 'Входящие (Inbox)', inboxSendBtn: 'Отправить' }),
} as const;
