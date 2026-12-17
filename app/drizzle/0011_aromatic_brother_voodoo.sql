CREATE TYPE "public"."chat_channel" AS ENUM('LINE', 'WEB');--> statement-breakpoint
CREATE TYPE "public"."chat_mode" AS ENUM('BOT', 'HUMAN');--> statement-breakpoint
CREATE TYPE "public"."chat_sender" AS ENUM('CUSTOMER', 'BOT', 'ADMIN');--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"sender" "chat_sender" NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"channel" "chat_channel" NOT NULL,
	"external_id" text NOT NULL,
	"user_id" uuid,
	"customer_name" text NOT NULL,
	"mode" "chat_mode" DEFAULT 'BOT' NOT NULL,
	"assigned_admin_id" uuid,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_thread_id_chat_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."chat_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_threads" ADD CONSTRAINT "chat_threads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_threads" ADD CONSTRAINT "chat_threads_assigned_admin_id_users_id_fk" FOREIGN KEY ("assigned_admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chat_messages_thread_created_idx" ON "chat_messages" USING btree ("thread_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "chat_threads_channel_external_uq" ON "chat_threads" USING btree ("channel","external_id");--> statement-breakpoint
CREATE INDEX "chat_threads_last_msg_idx" ON "chat_threads" USING btree ("last_message_at");