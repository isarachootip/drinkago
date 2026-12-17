import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, User } from '../common/auth';
import { parse } from '../common/validate';
import { ChatInboxService } from './chat-inbox.service';

const replySchema = z.object({
  content: z.string().trim().min(1, 'กรุณาพิมพ์ข้อความ').max(2000),
});

const modeSchema = z.object({
  mode: z.enum(['BOT', 'HUMAN']),
});

@Controller('admin/inbox')
@Roles('admin', 'warehouse')
export class ChatInboxController {
  constructor(private readonly inbox: ChatInboxService) {}

  @Get()
  listThreads() {
    return this.inbox.listThreads();
  }

  @Get(':threadId')
  getThread(@Param('threadId', ParseUUIDPipe) threadId: string) {
    return this.inbox.getThreadDetail(threadId);
  }

  @Post(':threadId/reply')
  reply(
    @Param('threadId', ParseUUIDPipe) threadId: string,
    @Body() body: unknown,
    @CurrentUser() admin: User,
  ) {
    const dto = parse(replySchema, body);
    return this.inbox.sendAdminReply(threadId, dto.content, admin.id);
  }

  @Patch(':threadId/mode')
  updateMode(@Param('threadId', ParseUUIDPipe) threadId: string, @Body() body: unknown) {
    const dto = parse(modeSchema, body);
    return this.inbox.setThreadMode(threadId, dto.mode);
  }
}
