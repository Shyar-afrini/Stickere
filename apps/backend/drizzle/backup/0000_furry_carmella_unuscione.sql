CREATE TABLE "backup" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"fileName" text NOT NULL,
	"size" integer NOT NULL,
	"packCount" integer NOT NULL,
	"stickerCount" integer NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"data" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE INDEX "backup_userId_createdAt_idx" ON "backup" USING btree ("userId","createdAt");