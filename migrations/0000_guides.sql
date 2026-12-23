CREATE TABLE `edges` (
	`guide_id` text NOT NULL,
	`from_id` text NOT NULL,
	`to_id` text NOT NULL,
	`position` integer NOT NULL,
	`title` text,
	PRIMARY KEY(`guide_id`, `from_id`, `to_id`),
	FOREIGN KEY (`guide_id`,`from_id`) REFERENCES `nodes`(`guide_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`guide_id`,`to_id`) REFERENCES `nodes`(`guide_id`,`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `guides` (
	`id` text PRIMARY KEY NOT NULL,
	`host_id` text NOT NULL,
	`thread_id` text,
	`worktree` text NOT NULL,
	`base` text NOT NULL,
	`title` text NOT NULL,
	`overview` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`published_at` text
);
--> statement-breakpoint
CREATE INDEX `guides_by_thread` ON `guides` (`thread_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `guides_by_update` ON `guides` (`updated_at`);--> statement-breakpoint
CREATE TABLE `nodes` (
	`guide_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`title` text NOT NULL,
	PRIMARY KEY(`guide_id`, `id`),
	FOREIGN KEY (`guide_id`) REFERENCES `guides`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `pieces` (
	`guide_id` text NOT NULL,
	`route_id` text NOT NULL,
	`step_number` integer NOT NULL,
	`position` integer NOT NULL,
	`file` text NOT NULL,
	`side` text,
	`from_line` integer,
	`to_line` integer,
	PRIMARY KEY(`guide_id`, `route_id`, `step_number`, `position`),
	FOREIGN KEY (`guide_id`,`route_id`,`step_number`) REFERENCES `steps`(`guide_id`,`route_id`,`number`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `routes` (
	`guide_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`title` text NOT NULL,
	`kind` text NOT NULL,
	PRIMARY KEY(`guide_id`, `id`),
	FOREIGN KEY (`guide_id`) REFERENCES `guides`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `steps` (
	`guide_id` text NOT NULL,
	`route_id` text NOT NULL,
	`number` integer NOT NULL,
	`position` integer NOT NULL,
	`title` text NOT NULL,
	`note` text,
	PRIMARY KEY(`guide_id`, `route_id`, `number`),
	FOREIGN KEY (`guide_id`,`route_id`) REFERENCES `routes`(`guide_id`,`id`) ON UPDATE no action ON DELETE cascade
);
