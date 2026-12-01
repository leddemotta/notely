CREATE TABLE `media_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`path` text NOT NULL,
	`label` text,
	`kind` text DEFAULT 'folder' NOT NULL,
	`recursive` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `media_sources_project_id_idx` ON `media_sources` (`project_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `media_sources_project_path_unique` ON `media_sources` (`project_id`,`path`);