CREATE TABLE "sharedPack" (
	"id" text PRIMARY KEY NOT NULL,
	"ownerId" text NOT NULL,
	"name" text NOT NULL,
	"visibility" text DEFAULT 'friends' NOT NULL,
	"friendsCanAdd" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sharedSticker" (
	"id" text PRIMARY KEY NOT NULL,
	"packId" text NOT NULL,
	"authorId" text NOT NULL,
	"name" text NOT NULL,
	"emojis" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"mimeType" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"image" "bytea" NOT NULL,
	"sound" "bytea",
	"soundDurationMs" integer,
	"remixOfId" text,
	"remixOfAuthorId" text,
	"position" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sharedSticker" ADD CONSTRAINT "sharedSticker_packId_sharedPack_id_fk" FOREIGN KEY ("packId") REFERENCES "public"."sharedPack"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sharedPack_ownerId_idx" ON "sharedPack" USING btree ("ownerId","updatedAt");--> statement-breakpoint
CREATE INDEX "sharedSticker_packId_idx" ON "sharedSticker" USING btree ("packId","position");--> statement-breakpoint
CREATE INDEX "sharedSticker_authorId_idx" ON "sharedSticker" USING btree ("authorId");