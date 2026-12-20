ALTER TABLE "profile" ADD COLUMN "isPublic" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "bio" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "invitedBy" text;--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_invitedBy_user_id_fk" FOREIGN KEY ("invitedBy") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "profile_invitedBy_idx" ON "profile" USING btree ("invitedBy");--> statement-breakpoint
CREATE INDEX "report_target_idx" ON "report" USING btree ("kind","targetId");