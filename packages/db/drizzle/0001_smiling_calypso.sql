CREATE TABLE "user_preferences" (
	"user_id" text PRIMARY KEY NOT NULL,
	"preferred_currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"default_location" varchar(100),
	"search_radius_km" integer DEFAULT 25 NOT NULL,
	"compact_cards" boolean DEFAULT false NOT NULL,
	"theme" varchar(10) DEFAULT 'system' NOT NULL,
	"mask_phone" boolean DEFAULT true NOT NULL,
	"escrow_default" boolean DEFAULT true NOT NULL,
	"price_alerts" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "apikey" DROP CONSTRAINT "apikey_key_unique";--> statement-breakpoint
ALTER TABLE "apikey" DROP CONSTRAINT "apikey_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "apikey" ALTER COLUMN "name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "apikey" ALTER COLUMN "start" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "apikey" ALTER COLUMN "prefix" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "apikey" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "apikey" ADD COLUMN "config_id" text DEFAULT 'default' NOT NULL;--> statement-breakpoint
ALTER TABLE "apikey" ADD COLUMN "reference_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "phone_number" varchar(32);--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "phone_number_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apikey" ADD CONSTRAINT "apikey_reference_id_user_id_fk" FOREIGN KEY ("reference_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_apikey_config" ON "apikey" USING btree ("config_id");--> statement-breakpoint
CREATE INDEX "idx_apikey_reference" ON "apikey" USING btree ("reference_id");