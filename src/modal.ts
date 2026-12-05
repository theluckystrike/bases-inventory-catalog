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
		});
	}

	const kpis = container.createDiv({ cls: 'bic-kpi-grid' });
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
		const card = kpis.createDiv({ cls: 'bic-kpi-card' });
		card.createDiv({ cls: 'bic-kpi-label', text: label });
		card.createDiv({ cls: 'bic-kpi-value', text: value });
	}

	if (report.items.length === 0) {
		container.createDiv({
			cls: 'bic-empty',
			text: 'No SKU asset notes matched the current filter. Log a SKU note to populate your inventory catalog.',
		});
		return;
	}

	if (report.alertQueue.length > 0) {
		const alertSec = container.createDiv({ cls: 'bic-section' });
		alertSec.createEl('h4', { text: 'Low-stock alert queue' });
		for (const item of report.alertQueue) {
			const row = alertSec.createDiv({ cls: 'bic-item-row' });
			const left = row.createDiv();
			if (options?.onOpenNote) {
				const link = left.createEl('a', {
					cls: 'bic-sku-name',
					text: `${item.sku} (${item.name})`,
					href: '#',
				});
				link.addEventListener('click', (evt) => {
					evt.preventDefault();
					options.onOpenNote?.(item.path);
				});
			} else {
				left.createSpan({ cls: 'bic-sku-name', text: `${item.sku} (${item.name})` });
			}
			left.createSpan({ cls: 'bic-badge', text: item.health });
			row.createDiv({
				cls: 'bic-sku-meta',
				text: `${item.location} · Qty ${item.quantity} / Reorder ${item.reorderPoint}`,
			});
		}
	}

	const locSec = container.createDiv({ cls: 'bic-section' });
	locSec.createEl('h4', { text: 'Location rollups' });
	for (const loc of report.locations) {
		const row = locSec.createDiv({ cls: 'bic-location-row' });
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
	private locationFilter = '';
	private skuPrefixFilter = '';
	private showValuation = false;

	constructor(app: App, callbacks: InventoryModalCallbacks) {
		super(app);
		this.callbacks = callbacks;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('bic-modal');
		contentEl.createEl('h3', { text: 'Bases inventory catalog' });

		const filters = contentEl.createDiv({ cls: 'bic-filter-bar' });
		const skuInput = filters.createEl('input', {
			cls: 'bic-filter-input',
			type: 'text',
			placeholder: 'Filter SKU prefix (e.g. HW-)',
		});
		skuInput.addEventListener('input', () => {
			this.skuPrefixFilter = skuInput.value.trim();
			this.refresh();
		});

		const locInput = filters.createEl('input', {
			cls: 'bic-filter-input',
			type: 'text',
			placeholder: 'Filter location (e.g. Warsaw)',
		});
		locInput.addEventListener('input', () => {
			this.locationFilter = locInput.value.trim();
			this.refresh();
		});

		const actions = contentEl.createDiv({ cls: 'bic-actions' });
		const addBtn = actions.createEl('button', { text: 'Log SKU asset' });
		addBtn.addEventListener('click', () => {
			void this.callbacks.onCreateSku().then(() => this.refresh());
		});

		const copyBtn = actions.createEl('button', { text: 'Copy Markdown' });
		copyBtn.addEventListener('click', () => {
			void this.callbacks.onCopySummary();
		});

		const valBtn = actions.createEl('button', { text: 'Valuation rollup (Pro)' });
		valBtn.addEventListener('click', () => {
			this.showValuation = !this.showValuation;
			if (this.showValuation && !isPro()) {
				proNotice(VALUATION_PRO_LEAD);
			}
			this.refresh();
		});

		const expBtn = actions.createEl('button', { text: 'Export valuation CSV (Pro)' });
		expBtn.addEventListener('click', () => {
			void this.callbacks.onExportCsv();
		});

		this.bodyEl = contentEl.createDiv();
		this.refresh();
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
		this.contentEl.empty();
		this.bodyEl = null;
	}
}
