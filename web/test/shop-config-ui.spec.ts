import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ShopConfig, shopConfigSchema } from '../src/api/shop-config-api';
import { AdminShopConfigPanel } from '../src/components/AdminShopConfigPanel';
import { ShopStatusBanner } from '../src/components/ShopStatusBanner';
import { translate } from '../src/i18n';
import { I18nProvider } from '../src/i18n/I18nContext';
import { AdminPage } from '../src/pages/AdminPage';

const sampleBase: ShopConfig = {
  autoScheduleEnabled: true,
  openTime: '09:00',
  closeTime: '16:00',
  busyMode: false,
  busyMessage: 'ขออภัย ขณะนี้ร้านมีออเดอร์จำนวนมาก งดรับออเดอร์ชั่วคราว',
  canOrder: true,
  status: 'OPEN',
  code: null,
  message: 'ร้านเปิดให้บริการ (09:00 – 16:00 น.)',
  currentTimeBangkok: '10:30',
};

describe('Shop Config & Busy Mode UI', () => {
  it('ตรวจสอบ Schema ของ ShopConfig ได้ถูกต้อง', () => {
    const parsed = shopConfigSchema.parse(sampleBase);
    expect(parsed.openTime).toBe('09:00');
    expect(parsed.closeTime).toBe('16:00');
    expect(parsed.canOrder).toBe(true);
  });

  it('แสดงแบนเนอร์เมื่อร้านปิดทำการ (CLOSED) และเมื่อติด Busy Mode (BUSY)', () => {
    const closedHtml = renderToStaticMarkup(
      React.createElement(
        I18nProvider,
        { initialLocale: 'th' },
        React.createElement(ShopStatusBanner, {
          config: {
            ...sampleBase,
            canOrder: false,
            status: 'CLOSED',
            code: 'SHOP_CLOSED',
            message: 'ขณะนี้ร้านปิดทำการ เปิดให้บริการเวลา 09:00 – 16:00 น. ครับ',
            currentTimeBangkok: '17:30',
          },
        }),
      ),
    );
    expect(closedHtml).toContain('shop-status-closed');
    expect(closedHtml).toContain(translate('th', 'shopBannerClosedTitle'));
    expect(closedHtml).toContain('09:00');
    expect(closedHtml).toContain('16:00');

    const busyHtml = renderToStaticMarkup(
      React.createElement(
        I18nProvider,
        { initialLocale: 'th' },
        React.createElement(ShopStatusBanner, {
          config: {
            ...sampleBase,
            busyMode: true,
            canOrder: false,
            status: 'BUSY',
            code: 'SHOP_BUSY',
            message: 'พักเติมน้ำชั่วคราว 30 นาทีครับ',
          },
        }),
      ),
    );
    expect(busyHtml).toContain('shop-status-busy');
    expect(busyHtml).toContain(translate('th', 'shopBannerBusyTitle'));
    expect(busyHtml).toContain('พักเติมน้ำชั่วคราว 30 นาทีครับ');
  });

  it('แสดงแท็บตั้งค่าร้านค้าเฉพาะสิทธิ์ admin เท่านั้น (ซ่อนจาก warehouse)', () => {
    const adminHtml = renderToStaticMarkup(
      React.createElement(
        I18nProvider,
        { initialLocale: 'th' },
        React.createElement(AdminPage, {
          staffSession: {
            token: 'tok-admin',
            user: { id: 'u1', lineUserId: 'dev-admin', username: 'admin', name: 'Admin', role: 'admin' },
          },
          onLogout: () => {},
          onNotify: () => {},
        }),
      ),
    );
    expect(adminHtml).toContain(translate('th', 'adminTabShopConfig'));

    const warehouseHtml = renderToStaticMarkup(
      React.createElement(
        I18nProvider,
        { initialLocale: 'th' },
        React.createElement(AdminPage, {
          staffSession: {
            token: 'tok-wh',
            user: { id: 'u2', lineUserId: 'dev-warehouse', username: 'warehouse', name: 'WH', role: 'warehouse' },
          },
          onLogout: () => {},
          onNotify: () => {},
        }),
      ),
    );
    expect(warehouseHtml).not.toContain(translate('th', 'adminTabShopConfig'));
  });

  it('เรนเดอร์หน้าตั้งค่าร้านค้า (AdminShopConfigPanel) พร้อมสวิตช์เวลาเปิด-ปิดและ Busy Mode', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        I18nProvider,
        { initialLocale: 'th' },
        React.createElement(AdminShopConfigPanel, { onNotify: () => {} }),
      ),
    );
    expect(html).toContain(translate('th', 'shopConfigTitle'));
    expect(html).toContain(translate('th', 'shopAutoScheduleTitle'));
    expect(html).toContain(translate('th', 'shopBusyModeTitle'));
    expect(html).toContain('type="time"');
    expect(html).toContain('role="switch"');
  });
});
