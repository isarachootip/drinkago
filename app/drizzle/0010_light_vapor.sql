ALTER TABLE "voice_settings" ADD COLUMN "line_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "voice_settings" ADD COLUMN "web_enabled" boolean DEFAULT false NOT NULL;