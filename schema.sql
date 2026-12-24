CREATE TABLE `leases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tenant` integer NOT NULL,
	`space` integer NOT NULL,
	`start` text NOT NULL,
	`end` text NOT NULL,
	`terms` text NOT NULL,
	`status` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ratings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`author` integer NOT NULL,
	`kind` text NOT NULL,
	`target` integer NOT NULL,
	`stars` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ratings_author_kind_target_unique` ON `ratings` (`author`,`kind`,`target`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`token` text PRIMARY KEY NOT NULL,
	`uid` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `spaces` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner` integer NOT NULL,
	`title` text NOT NULL,
	`area` text NOT NULL,
	`price` integer NOT NULL,
	`capacity` integer NOT NULL,
	`photo` integer NOT NULL,
	`description` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`password` text NOT NULL,
	`skills` text NOT NULL,
	`projects` text NOT NULL,
	`bio` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);