import { App, setIcon } from "obsidian";
import { RepositoryChanges } from "./git";
import { REPOSITORY_FOLDERS } from "./repository";

type Status = "M" | "C" | "D";

const STATUS_CLASSES: Record<Status, string> = {
	M: "custom-status--modified",
	C: "custom-status--created",
	D: "custom-status--deleted",
};

/** Adds change badges and sync buttons to the file explorer. */
export function updateExplorer(
	app: App,
	changesByRepo: Map<string, RepositoryChanges>,
	onSync: (repoPath: string) => void,
) {
	const statuses = new Map<string, Status>();
	changesByRepo.forEach((changes, repoPath) => {
		const add = (paths: string[], status: Status) =>
			paths.forEach((path) =>
				statuses.set(`${repoPath}/${path}`, status),
			);
		add(changes.modified, "M");
		add(changes.created, "C");
		add(changes.deleted, "D");
	});

	getExplorerItems(app).forEach((item) => {
		const path = item.getAttribute("data-path") ?? "";
		if (!REPOSITORY_FOLDERS.some((dir) => path.startsWith(`${dir}/`))) {
			return;
		}

		if (changesByRepo.has(path)) {
			decorateRepository(item, () => onSync(path));
			return;
		}

		clearItem(item);
		const status = statuses.get(path);
		if (status) {
			item.createSpan({
				cls: ["custom-status", STATUS_CLASSES[status]],
				text: ` (${status})`,
			});
		}
	});
}

/**
 * Calls onRowsAdded when the explorer renders new rows. Obsidian creates rows
 * only when a folder is expanded or scrolled into view.
 */
export function createExplorerObserver(
	onRowsAdded: () => void,
): MutationObserver {
	return new MutationObserver((mutations) => {
		const rowsAdded = mutations.some((mutation) =>
			Array.from(mutation.addedNodes).some(
				(node) =>
					node.nodeType === Node.ELEMENT_NODE &&
					(node as Element).querySelector(".tree-item-self") !==
						null,
			),
		);
		if (rowsAdded) onRowsAdded();
	});
}

export function observeExplorer(app: App, observer: MutationObserver) {
	getExplorerContainers(app).forEach((container) =>
		observer.observe(container, { childList: true, subtree: true }),
	);
}

/** Removes everything updateExplorer added. */
export function clearExplorer(app: App) {
	getExplorerItems(app).forEach(clearItem);
}

function clearItem(item: Element) {
	item.querySelectorAll(".custom-status, .sync-button").forEach((el) =>
		el.remove(),
	);
	item.removeClass("gitlab-repo-tree-item");
}

function getExplorerContainers(app: App): Element[] {
	return app.workspace
		.getLeavesOfType("file-explorer")
		.flatMap((leaf) =>
			Array.from(
				leaf.view.containerEl.querySelectorAll(".nav-files-container"),
			),
		);
}

function getExplorerItems(app: App): Element[] {
	return getExplorerContainers(app).flatMap((container) =>
		Array.from(container.querySelectorAll(".tree-item-self")),
	);
}

function decorateRepository(item: Element, onSync: () => void) {
	if (item.querySelector(".sync-button")) return;

	item.addClass("gitlab-repo-tree-item");
	const icon = item.createSpan({
		cls: ["custom-status", "custom-status--repo"],
		prepend: true,
	});
	setIcon(icon, "folder-git-2");

	const button = item.createDiv({
		cls: "sync-button",
		attr: { "aria-label": "Sync repository" },
	});
	setIcon(button, "refresh-ccw");
	button.addEventListener("click", (event) => {
		event.stopPropagation();
		event.preventDefault();
		onSync();
	});
}
