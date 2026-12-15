CREATE TABLE "shop_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"auto_schedule_enabled" boolean DEFAULT true NOT NULL,
	"open_time" text DEFAULT '09:00' NOT NULL,
	"close_time" text DEFAULT '16:00' NOT NULL,
	"busy_mode" boolean DEFAULT false NOT NULL,
	"busy_message" text DEFAULT 'ขออภัย ขณะนี้ร้านมีออเดอร์จำนวนมาก งดรับออเดอร์ชั่วคราว ขออภัยในความไม่สะดวกครับ' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
