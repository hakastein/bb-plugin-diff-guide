CREATE TABLE `block_edges` (
	`guide_id` text NOT NULL,
	`block_id` text NOT NULL,
	`from_id` text NOT NULL,
	`to_id` text NOT NULL,
	`position` integer NOT NULL,
	`title` text,
	PRIMARY KEY(`guide_id`, `block_id`, `from_id`, `to_id`),
	FOREIGN KEY (`guide_id`,`block_id`,`from_id`) REFERENCES `block_nodes`(`guide_id`,`block_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`guide_id`,`block_id`,`to_id`) REFERENCES `block_nodes`(`guide_id`,`block_id`,`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `block_nodes` (
	`guide_id` text NOT NULL,
	`block_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`title` text NOT NULL,
	PRIMARY KEY(`guide_id`, `block_id`, `id`),
	FOREIGN KEY (`guide_id`,`block_id`) REFERENCES `blocks`(`guide_id`,`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `block_routes` (
	`guide_id` text NOT NULL,
	`route_id` text NOT NULL,
	`block_id` text NOT NULL,
	PRIMARY KEY(`guide_id`, `route_id`),
	FOREIGN KEY (`guide_id`,`route_id`) REFERENCES `routes`(`guide_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`guide_id`,`block_id`) REFERENCES `blocks`(`guide_id`,`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `blocks` (
	`guide_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`title` text NOT NULL,
	`summary` text,
	PRIMARY KEY(`guide_id`, `id`),
	FOREIGN KEY (`guide_id`) REFERENCES `guides`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `read_mark_ranges` (
	`guide_id` text NOT NULL,
	`route_id` text NOT NULL,
	`path` text NOT NULL,
	`side` text NOT NULL,
	`from_line` integer NOT NULL,
	`to_line` integer NOT NULL,
	PRIMARY KEY(`guide_id`, `route_id`, `path`, `side`, `from_line`),
	FOREIGN KEY (`guide_id`,`route_id`,`path`) REFERENCES `read_marks`(`guide_id`,`route_id`,`path`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `read_marks` (
	`guide_id` text NOT NULL,
	`route_id` text NOT NULL,
	`path` text NOT NULL,
	`version` text NOT NULL,
	`is_edited` integer NOT NULL,
	PRIMARY KEY(`guide_id`, `route_id`, `path`),
	FOREIGN KEY (`guide_id`) REFERENCES `guides`(`id`) ON UPDATE no action ON DELETE cascade
);
