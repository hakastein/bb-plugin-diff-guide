ALTER TABLE `guides` ADD `moves` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `route_files` DROP COLUMN `moved_to`;