import { Modal, type App } from 'obsidian';
import { formatMoney, type InventoryCatalogReport } from './engine';
import {
	isPro,
	LARGE_CATALOG_PRO_LEAD,
	proNotice,
	VALUATION_PRO_LEAD,
} from './pro';

export function renderInventoryReport(
	container: HTMLElement,
	report: InventoryCatalogReport,
	options?: { showValuation?: boolean; onOpenNote?: (path: string) => void },
): void {
	container.empty();

	if (report.proNoticeNeeded) {
		container.createDiv({
			cls: 'bic-banner',
			text: 'Showing free tier cap (3 locations / 100 SKUs). NoteMods Pro unlocks up to 100 locations and 10,000 SKUs.',
			attr: { role: 'note', 'aria-label': 'Free tier limit notice' },
		});
	}

	const kpis = container.createDiv({
		cls: 'bic-kpi-grid',
		attr: { role: 'region', 'aria-label': 'Inventory summary metrics' },
	});
	const cards: Array<[string, string]> = [
		['Total SKUs', String(report.skuCount)],
		['Units on hand', String(report.totalUnits)],
		['Low-stock alerts', String(report.lowStockCount + report.outOfStockCount)],
		['Cost valuation', formatMoney(report.totalCostValue, report.currency)],
	];
	if (options?.showValuation) {
		cards.push(
			['Retail valuation', formatMoney(report.totalRetailValue, report.currency)],
			['Gross margin', `${report.grossMarginPercent}%`],
			['Est. reorder cost', formatMoney(report.reorderCostTotal, report.currency)],
		);
	}
	for (const [label, value] of cards) {
		const card = kpis.createDiv({ cls: 'bic-kpi-card', attr: { role: 'group', 'aria-label': `${label} ${value}` } });
		card.createDiv({ cls: 'bic-kpi-label', text: label });
		card.createDiv({ cls: 'bic-kpi-value', text: value });
	}

	if (report.items.length === 0) {
		container.createDiv({
			cls: 'bic-empty',
			text: 'No SKU asset notes matched the current filter. Log a SKU note to populate your inventory catalog.',
			attr: { role: 'status', 'aria-live': 'polite' },
		});
		return;
	}

	if (report.alertQueue.length > 0) {
		const alertSec = container.createDiv({
			cls: 'bic-section',
			attr: { role: 'region', 'aria-label': 'Low-stock alert queue' },
		});
		alertSec.createEl('h4', { text: 'Low-stock alert queue' });
		const alertList = alertSec.createDiv({ attr: { role: 'list', 'aria-label': 'Low-stock SKUs' } });
		for (const item of report.alertQueue) {
			const row = alertList.createDiv({ cls: 'bic-item-row', attr: { role: 'listitem' } });
			const left = row.createDiv();
			if (options?.onOpenNote) {
				const link = left.createEl('a', {
					cls: 'bic-sku-name',
					text: `${item.sku} (${item.name})`,
					href: '#',
					attr: { 'aria-label': `Open note for ${item.sku} ${item.name}` },
				});
				link.addEventListener('click', (evt) => {
					evt.preventDefault();
					options.onOpenNote?.(item.path);
				});
			} else {
				left.createSpan({ cls: 'bic-sku-name', text: `${item.sku} (${item.name})` });
			}
			left.createSpan({ cls: 'bic-badge', text: item.health, attr: { 'aria-label': `Stock status ${item.health}` } });
			row.createDiv({
				cls: 'bic-sku-meta',
				text: `${item.location} · Qty ${item.quantity} / Reorder ${item.reorderPoint}`,
			});
		}
	}

	const locSec = container.createDiv({
		cls: 'bic-section',
		attr: { role: 'region', 'aria-label': 'Location rollups' },
	});
	locSec.createEl('h4', { text: 'Location rollups' });
	const locList = locSec.createDiv({ attr: { role: 'list', 'aria-label': 'Inventory locations' } });
	for (const loc of report.locations) {
		const row = locList.createDiv({ cls: 'bic-location-row', attr: { role: 'listitem' } });
		row.createDiv({ cls: 'bic-location-name', text: loc.location });
		row.createDiv({
			cls: 'bic-location-meta',
			text: `${loc.skuCount} SKUs · ${loc.totalUnits} units · ${formatMoney(loc.costValue, report.currency)}`,
		});
	}
}

export interface InventoryModalCallbacks {
	getReport: (filters: { locationFilter: string; skuPrefixFilter: string }) => InventoryCatalogReport;
	onCreateSku: () => Promise<void>;
	onCopySummary: () => Promise<void>;
	onExportCsv: () => Promise<void>;
}

export class BasesInventoryCatalogModal extends Modal {
	private callbacks: InventoryModalCallbacks;
	private bodyEl: HTMLElement | null = null;
	private statusEl: HTMLElement | null = null;
	private valBtn: HTMLButtonElement | null = null;
	private skuInput: HTMLInputElement | null = null;
	private locationFilter = '';
	private skuPrefixFilter = '';
	private showValuation = false;
	private keydownHandler: ((evt: KeyboardEvent) => void) | null = null;

	constructor(app: App, callbacks: InventoryModalCallbacks) {
		super(app);
		this.callbacks = callbacks;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('bic-modal');
		contentEl.setAttribute('aria-label', 'Bases inventory catalog');
		contentEl.createEl('h3', { text: 'Bases inventory catalog' });

		const filters = contentEl.createDiv({
			cls: 'bic-filter-bar',
			attr: { role: 'search', 'aria-label': 'Filter inventory catalog' },
		});
		const skuInput = filters.createEl('input', {
			cls: 'bic-filter-input',
			type: 'text',
			placeholder: 'Filter SKU prefix (e.g. HW-)',
			attr: { 'aria-label': 'Filter by SKU prefix' },
		});
		this.skuInput = skuInput;
		skuInput.addEventListener('input', () => {
			this.skuPrefixFilter = skuInput.value.trim();
			this.refresh();
		});

		const locInput = filters.createEl('input', {
			cls: 'bic-filter-input',
			type: 'text',
			placeholder: 'Filter location (e.g. Warsaw)',
			attr: { 'aria-label': 'Filter by location' },
		});
		locInput.addEventListener('input', () => {
			this.locationFilter = locInput.value.trim();
			this.refresh();
		});

		const actions = contentEl.createDiv({
			cls: 'bic-actions',
			attr: { role: 'toolbar', 'aria-label': 'Inventory catalog actions' },
		});
		const addBtn = actions.createEl('button', {
			text: 'Log SKU asset',
			attr: { type: 'button', 'aria-label': 'Create a new SKU asset note' },
		});
		addBtn.addEventListener('click', () => {
			void this.runAction(async () => {
				await this.callbacks.onCreateSku();
				this.refresh();
				this.announce('Created SKU asset note and refreshed catalog.');
			}, 'Could not create SKU asset note.');
		});

		const copyBtn = actions.createEl('button', {
			text: 'Copy Markdown',
			attr: { type: 'button', 'aria-label': 'Copy inventory Markdown summary (shortcut C)' },
		});
		copyBtn.addEventListener('click', () => {
			void this.runAction(async () => {
				await this.callbacks.onCopySummary();
				this.announce('Copied inventory Markdown summary.');
			}, 'Could not copy inventory summary.');
		});

		const valBtn = actions.createEl('button', {
			text: 'Valuation rollup (Pro)',
			attr: {
				type: 'button',
				'aria-pressed': 'false',
				'aria-label': 'Toggle Pro valuation rollup (shortcut V)',
			},
		});
		this.valBtn = valBtn;
		valBtn.addEventListener('click', () => {
			this.toggleValuation();
		});

		const expBtn = actions.createEl('button', {
			text: 'Export valuation CSV (Pro)',
			attr: { type: 'button', 'aria-label': 'Export Pro valuation CSV and reorder sheet' },
		});
		expBtn.addEventListener('click', () => {
			void this.runAction(async () => {
				await this.callbacks.onExportCsv();
				this.announce('Completed valuation CSV export.');
			}, 'Could not export valuation CSV.');
		});

		this.statusEl = contentEl.createDiv({
			cls: 'bic-live-status',
			attr: { role: 'status', 'aria-live': 'polite' },
		});

		this.bodyEl = contentEl.createDiv();
		this.refresh();

		this.keydownHandler = (evt: KeyboardEvent) => {
			const target = evt.target as HTMLElement | null;
			if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
				return;
			}
			if (evt.metaKey || evt.ctrlKey || evt.altKey) return;
			const key = evt.key.toLowerCase();
			if (key === '/') {
				evt.preventDefault();
				this.skuInput?.focus();
			} else if (key === 'r') {
				evt.preventDefault();
				this.refresh();
				this.announce('Refreshed inventory catalog.');
			} else if (key === 'c') {
				evt.preventDefault();
				void this.runAction(async () => {
					await this.callbacks.onCopySummary();
					this.announce('Copied inventory Markdown summary.');
				}, 'Could not copy inventory summary.');
			} else if (key === 'v') {
				evt.preventDefault();
				this.toggleValuation();
			}
		};
		contentEl.addEventListener('keydown', this.keydownHandler);
	}

	private toggleValuation(): void {
		this.showValuation = !this.showValuation;
		this.valBtn?.setAttribute('aria-pressed', String(this.showValuation));
		if (this.showValuation && !isPro()) {
			proNotice(VALUATION_PRO_LEAD);
		}
		this.refresh();
		this.announce(this.showValuation ? 'Valuation rollup enabled.' : 'Valuation rollup collapsed.');
	}

	private async runAction(task: () => Promise<void>, fallbackError: string): Promise<void> {
		try {
			await task();
		} catch {
			this.announce(fallbackError);
		}
	}

	private announce(message: string): void {
		if (this.statusEl) {
			this.statusEl.setText(message);
		}
	}

	private refresh(): void {
		if (!this.bodyEl) return;
		const report = this.callbacks.getReport({
			locationFilter: this.locationFilter,
			skuPrefixFilter: this.skuPrefixFilter,
		});
		if (report.proNoticeNeeded && !isPro()) {
			proNotice(LARGE_CATALOG_PRO_LEAD);
		}
		renderInventoryReport(this.bodyEl, report, {
			showValuation: this.showValuation && isPro(),
			onOpenNote: (path) => {
				void this.app.workspace.openLinkText(path, '');
				this.close();
			},
		});
	}

	onClose(): void {
		if (this.keydownHandler) {
			this.contentEl.removeEventListener('keydown', this.keydownHandler);
			this.keydownHandler = null;
		}
		this.contentEl.empty();
		this.bodyEl = null;
		this.statusEl = null;
		this.valBtn = null;
		this.skuInput = null;
	}
}
