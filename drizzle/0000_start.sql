CREATE TABLE IF NOT EXISTS "lyrics_cache" (
	"spotify_id" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"synced" text,
	"plain" text,
	"instrumental" boolean DEFAULT false NOT NULL,
	"fetched_at" timestamp DEFAULT now() NOT NULL,
	"offset_ms" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"spotify_user_id" text NOT NULL,
	"spotify_uri" text NOT NULL,
	"entity_type" text NOT NULL,
	"note" text NOT NULL,
	"category" text,
	"date_label" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memories_user_uri_unique" UNIQUE("spotify_user_id","spotify_uri")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scrapbook_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text DEFAULT 'main',
	"data" jsonb NOT NULL,
	"is_current" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "is_current_unique" ON "scrapbook_versions" USING btree ("is_current") WHERE "is_current" = true;