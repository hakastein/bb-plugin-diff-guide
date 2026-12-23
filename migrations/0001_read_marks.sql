CREATE TABLE `read_files` (
	`host_id` text NOT NULL,
	`worktree` text NOT NULL,
	`path` text NOT NULL,
	`version` text NOT NULL,
	PRIMARY KEY(`host_id`, `worktree`, `path`)
);
--> statement-breakpoint
CREATE TABLE `read_lines` (
	`host_id` text NOT NULL,
	`worktree` text NOT NULL,
	`path` text NOT NULL,
	`side` text NOT NULL,
	`line` integer NOT NULL,
	PRIMARY KEY(`host_id`, `worktree`, `path`, `side`, `line`),
	FOREIGN KEY (`host_id`,`worktree`,`path`) REFERENCES `read_files`(`host_id`,`worktree`,`path`) ON UPDATE no action ON DELETE cascade
);
