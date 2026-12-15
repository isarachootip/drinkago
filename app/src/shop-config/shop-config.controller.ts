import { Body, Controller, Get, Patch } from '@nestjs/common';
import { z } from 'zod';
import { Public, Roles } from '../common/auth';
import { parse } from '../common/validate';
import { ShopConfigService } from './shop-config.service';

const timeField = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'รูปแบบเวลาต้องเป็น HH:mm');

const updateShopConfigSchema = z
  .object({
    autoScheduleEnabled: z.boolean().optional(),
    openTime: timeField.optional(),
    closeTime: timeField.optional(),
    busyMode: z.boolean().optional(),
    busyMessage: z.string().max(500).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'ต้องระบุข้อมูลที่ต้องการอัปเดตอย่างน้อย 1 รายการ' });

@Controller()
export class ShopConfigController {
  constructor(private readonly shopConfig: ShopConfigService) {}

  @Get('shop-config')
  @Public()
  getPublicConfig() {
    return this.shopConfig.getStatus();
  }

  @Patch('admin/shop-config')
  @Roles('admin')
  updateAdminConfig(@Body() body: unknown) {
    return this.shopConfig.updateConfig(parse(updateShopConfigSchema, body));
  }
}
