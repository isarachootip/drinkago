CREATE TABLE "voice_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"gemini_api_key_enc" text,
	"model" text DEFAULT 'gemini-2.5-flash-native-audio-preview-12-2025' NOT NULL,
	"chat_model" text DEFAULT 'gemini-2.5-flash' NOT NULL,
	"voice_name" text DEFAULT 'Aoede' NOT NULL,
	"bot_name" text DEFAULT 'น้องดริ้งก์' NOT NULL,
	"max_duration_sec" integer DEFAULT 300 NOT NULL,
	"silence_timeout_sec" integer DEFAULT 45 NOT NULL,
	"system_prompt_extra" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
