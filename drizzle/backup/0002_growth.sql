CREATE TABLE "challengeEntry" (
	"id" text PRIMARY KEY NOT NULL,
	"week" text NOT NULL,
	"authorId" text NOT NULL,
	"name" text NOT NULL,
	"mimeType" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"image" "bytea" NOT NULL,
	"visibility" text DEFAULT 'friends' NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"voteCount" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challengeEntry_week_author" UNIQUE("week","authorId")
);
--> statement-breakpoint
CREATE TABLE "challengeVote" (
	"entryId" text NOT NULL,
	"voterId" text NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challengeVote_entryId_voterId_pk" PRIMARY KEY("entryId","voterId")
);
--> statement-breakpoint
CREATE TABLE "dropCollect" (
	"dropId" text NOT NULL,
	"userId" text NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dropCollect_dropId_userId_pk" PRIMARY KEY("dropId","userId")
);
--> statement-breakpoint
CREATE TABLE "packSave" (
	"packId" text NOT NULL,
	"userId" text NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "packSave_packId_userId_pk" PRIMARY KEY("packId","userId")
);
--> statement-breakpoint
CREATE TABLE "stickerDrop" (
	"id" text PRIMARY KEY NOT NULL,
	"authorId" text NOT NULL,
	"name" text NOT NULL,
	"mimeType" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"image" "bytea" NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sharedPack" ADD COLUMN "listed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sharedPack" ADD COLUMN "hidden" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sharedPack" ADD COLUMN "saveCount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "challengeVote" ADD CONSTRAINT "challengeVote_entryId_challengeEntry_id_fk" FOREIGN KEY ("entryId") REFERENCES "public"."challengeEntry"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dropCollect" ADD CONSTRAINT "dropCollect_dropId_stickerDrop_id_fk" FOREIGN KEY ("dropId") REFERENCES "public"."stickerDrop"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "packSave" ADD CONSTRAINT "packSave_packId_sharedPack_id_fk" FOREIGN KEY ("packId") REFERENCES "public"."sharedPack"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "challengeEntry_week_idx" ON "challengeEntry" USING btree ("week","voteCount");--> statement-breakpoint
CREATE INDEX "challengeEntry_authorId_idx" ON "challengeEntry" USING btree ("authorId");--> statement-breakpoint
CREATE INDEX "challengeVote_voterId_idx" ON "challengeVote" USING btree ("voterId");--> statement-breakpoint
CREATE INDEX "dropCollect_userId_idx" ON "dropCollect" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "packSave_userId_idx" ON "packSave" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "stickerDrop_authorId_idx" ON "stickerDrop" USING btree ("authorId","expiresAt");--> statement-breakpoint
CREATE INDEX "sharedPack_discover_idx" ON "sharedPack" USING btree ("listed","saveCount");