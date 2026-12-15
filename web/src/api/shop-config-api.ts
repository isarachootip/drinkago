import { z } from 'zod';
import { requestJson } from './role-api';

export const shopConfigSchema = z.object({
  autoScheduleEnabled: z.boolean(),
  openTime: z.string(),
  closeTime: z.string(),
  busyMode: z.boolean(),
  busyMessage: z.string(),
  canOrder: z.boolean(),
  status: z.enum(['OPEN', 'BUSY', 'CLOSED']),
  code: z.enum(['SHOP_BUSY', 'SHOP_CLOSED']).nullable(),
  message: z.string(),
  currentTimeBangkok: z.string(),
});

export type ShopConfig = z.infer<typeof shopConfigSchema>;

export interface UpdateShopConfigPayload {
  autoScheduleEnabled?: boolean;
  openTime?: string;
  closeTime?: string;
  busyMode?: boolean;
  busyMessage?: string;
}

export const shopConfigApi = {
  getPublic: async (): Promise<ShopConfig> =>
    shopConfigSchema.parse(await requestJson('/shop-config')),

  update: async (body: UpdateShopConfigPayload, user = 'dev-admin'): Promise<ShopConfig> =>
    shopConfigSchema.parse(
      await requestJson('/admin/shop-config', {
        method: 'PATCH',
        body,
        useStaffToken: true,
        userOverride: user,
      }),
    ),
};
