import 'dotenv/config';
/**
 * ข้อมูลตั้งต้นสำหรับพัฒนาและทดสอบ (ราคาเป็นค่าตัวอย่าง แก้ได้ใน Back Office ภายหลัง)
 * ผู้ใช้ทดสอบเข้าระบบด้วย header x-dev-user: <lineUserId> ในโหมด AUTH_MODE=dev
 */
import { eq, or, sql } from 'drizzle-orm';
import { hashPassword } from '../common/password';
import { runOneTimeOrderReset } from '../orders/order-reset';
import { createDb } from './db';
import { products, shopSettings, stationBagLedger, users, voiceSettings, waterStations } from './schema';
import { SAMPLE_STATIONS } from './seed-stations';
import { inferStationRegion } from '../stations/station-regions';

export { SAMPLE_STATIONS };

const SYSADMIN_BOOTSTRAP_KEY = 'bootstrap_sysadmin_2026_v1';
/** Pre-computed salted scrypt hash (ห้ามเก็บ plaintext password ในโค้ด) */
const SYSADMIN_PASSWORD_HASH =
  'fc4d60d7c191949b9a0bbdedc3208def:54e672d05813c1c26f052fbebf1e5301de18fff583585ff540fb4dbe00d29436d4d5a09714d3c34715a2c0c1e4d52cb2f020190131a7d928e55ce3ff76632573';

export const DEV_USERS = [
  { lineUserId: 'dev-admin', username: 'admin', passwordHash: hashPassword('admin1234'), role: 'admin' as const, name: 'แอดมินทดสอบ' },
  { lineUserId: 'dev-warehouse', username: 'warehouse', passwordHash: hashPassword('warehouse1234'), role: 'warehouse' as const, name: 'คลังทดสอบ' },
  { lineUserId: 'dev-rider', username: 'rider', passwordHash: hashPassword('rider1234'), role: 'rider' as const, name: 'ไรเดอร์ทดสอบ', vehicle: 'มอเตอร์ไซค์ กข-1234', zone: 'A' },
  { lineUserId: 'dev-rider-2', role: 'rider' as const, name: 'ไรเดอร์ทดสอบ 2', vehicle: 'มอเตอร์ไซค์ ขค-5678', zone: 'B' },
  { lineUserId: 'dev-customer', username: 'customer', passwordHash: hashPassword('customer1234'), role: 'customer' as const, name: 'ลูกค้าทดสอบ', phone: '0812345678', pdpaConsentAt: new Date() },
];

export const SAMPLE_PRODUCTS = [
  {
    sku: 'WATER-TANK-18L',
    name: 'น้ำดื่มแบบถัง',
    priceSatang: 6000,
    isReturnable: true,
    imageUrl: null,
  },
  {
    sku: 'WATER-PACK-12',
    name: 'น้ำดื่มแบบแพ็ก',
    priceSatang: 5500,
    isReturnable: false,
    imageUrl: null,
  },
];

const LEGACY_UNSPLASH_URLS = [
  'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1564419320461-6870880221ad?auto=format&fit=crop&w=600&q=80',
];

export async function seed(url: string) {
  const { db, pool } = createDb(url);
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS uploaded_files (
        filename TEXT PRIMARY KEY,
        mimetype TEXT NOT NULL,
        size INTEGER NOT NULL,
        content_base64 TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    await db.insert(users).values(DEV_USERS).onConflictDoNothing();
    await db.insert(products).values(SAMPLE_PRODUCTS).onConflictDoNothing();
    await db.insert(shopSettings).values({ id: 1 }).onConflictDoNothing();
    await db.insert(voiceSettings).values({ id: 1 }).onConflictDoNothing();
    const allProds = await db.select().from(products);
    for (const p of allProds) {
      if (p.sku === 'WATER-PACK-12' && p.priceSatang === 220000) {
        await db.update(products).set({ priceSatang: 5500 }).where(eq(products.id, p.id));
      }
      if (!p.imageUrl) continue;
      if (LEGACY_UNSPLASH_URLS.includes(p.imageUrl)) {
        await db.update(products).set({ imageUrl: null }).where(eq(products.id, p.id));
        continue;
      }
      const idx = p.imageUrl.indexOf('/uploads/');
      if (idx >= 0) {
        const rel = p.imageUrl.slice(idx);
        const filename = rel.replace(/^\/uploads\//, '');
        const found = await db.execute<{ filename: string }>(
          sql`SELECT filename FROM uploaded_files WHERE filename = ${filename} LIMIT 1`,
        );
        if (found.rows.length === 0) {
          await db.update(products).set({ imageUrl: null }).where(eq(products.id, p.id));
        } else if (idx > 0) {
          await db.update(products).set({ imageUrl: rel }).where(eq(products.id, p.id));
        }
      }
    }
    await db.insert(waterStations).values(SAMPLE_STATIONS).onConflictDoNothing();
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS system_migrations_log (
        key TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    const regionBackfilled = await db.execute<{ key: string }>(
      sql`SELECT key FROM system_migrations_log WHERE key = 'backfill_station_regions_v1' LIMIT 1`,
    );
    if (regionBackfilled.rows.length === 0) {
      const existingStations = await db.select().from(waterStations);
      for (const st of existingStations) {
        const sampleMatch = SAMPLE_STATIONS.find((s) => s.code === st.code);
        const targetRegion = sampleMatch?.region ?? inferStationRegion(st.name, st.addressDetail);
        if (st.region !== targetRegion) {
          await db.update(waterStations).set({ region: targetRegion }).where(eq(waterStations.id, st.id));
        }
      }
      await db.execute(sql`
        INSERT INTO system_migrations_log (key) VALUES ('backfill_station_regions_v1') ON CONFLICT (key) DO NOTHING
      `);
    }

    const sysadminBootstrapped = await db.execute<{ key: string }>(
      sql`SELECT key FROM system_migrations_log WHERE key = ${SYSADMIN_BOOTSTRAP_KEY} LIMIT 1`,
    );
    if (sysadminBootstrapped.rows.length === 0) {
      const [existingSys] = await db
        .select()
        .from(users)
        .where(or(eq(users.username, 'sysadmin'), eq(users.lineUserId, 'sysadmin')))
        .limit(1);
      if (existingSys) {
        await db
          .update(users)
          .set({ username: 'sysadmin', role: 'admin', active: true, passwordHash: SYSADMIN_PASSWORD_HASH })
          .where(eq(users.id, existingSys.id));
      } else {
        await db.insert(users).values({
          lineUserId: 'sysadmin',
          username: 'sysadmin',
          passwordHash: SYSADMIN_PASSWORD_HASH,
          role: 'admin',
          name: 'ผู้ดูแลระบบ (SysAdmin)',
          active: true,
        });
      }
      await db.execute(
        sql`INSERT INTO system_migrations_log (key) VALUES (${SYSADMIN_BOOTSTRAP_KEY}) ON CONFLICT (key) DO NOTHING`,
      );
    }

    const [admin] = await db.select().from(users).where(eq(users.lineUserId, 'dev-admin')).limit(1);
    if (admin && (!admin.username || !admin.passwordHash)) {
      await db.update(users).set({ username: 'admin', passwordHash: hashPassword('admin1234'), active: true }).where(eq(users.id, admin.id));
    }
    const [wh] = await db.select().from(users).where(eq(users.lineUserId, 'dev-warehouse')).limit(1);
    if (wh && (!wh.username || !wh.passwordHash)) {
      await db.update(users).set({ username: 'warehouse', passwordHash: hashPassword('warehouse1234'), active: true }).where(eq(users.id, wh.id));
    }
    const [rd] = await db.select().from(users).where(eq(users.lineUserId, 'dev-rider')).limit(1);
    if (rd && (!rd.username || !rd.passwordHash)) {
      await db.update(users).set({ username: 'rider', passwordHash: hashPassword('rider1234'), active: true }).where(eq(users.id, rd.id));
    }
    const [cust] = await db.select().from(users).where(eq(users.lineUserId, 'dev-customer')).limit(1);
    if (cust && (!cust.username || !cust.passwordHash)) {
      await db.update(users).set({ username: 'customer', passwordHash: hashPassword('customer1234'), active: true }).where(eq(users.id, cust.id));
    }
    await runOneTimeOrderReset(db);
    const stations = await db.select().from(waterStations);
    if (admin) {
      for (const st of stations) {
        const [{ n }] = await db
          .select({ n: sql<number>`coalesce(sum(${stationBagLedger.qty}), 0)::int` })
          .from(stationBagLedger)
          .where(eq(stationBagLedger.stationId, st.id));
        if (n === 0) {
          await db.insert(stationBagLedger).values({
            stationId: st.id,
            movement: 'RESTOCK_IN',
            qty: 50,
            actorId: admin.id,
            note: 'สต็อกถุงตั้งต้นประจำตู้กดน้ำ',
          });
        }
      }
    }
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  seed(process.env.DATABASE_URL ?? 'postgres://drinkgo:drinkgo@localhost:5433/drinkgo')
    .then(() => console.log('seeded'))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
