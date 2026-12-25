CREATE TABLE `route_files` (
	`guide_id` text NOT NULL,
	`route_id` text NOT NULL,
	`path` text NOT NULL,
	`position` integer NOT NULL,
	`note` text NOT NULL,
	`side` text,
	`from_line` integer,
	`to_line` integer,
	`version` text,
	PRIMARY KEY(`guide_id`, `route_id`, `path`),
	FOREIGN KEY (`guide_id`,`route_id`) REFERENCES `routes`(`guide_id`,`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `routes` ADD `flow` text;