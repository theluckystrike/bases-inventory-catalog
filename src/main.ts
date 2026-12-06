import { Notice, Plugin, TFile, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	buildInventoryCatalogReport,
	parseBaseInventoryConfig,
	type InventoryCatalogReport,
	type InventoryNote,
} from './engine';
import { BasesInventoryCatalogModal, renderInventoryReport } from './modal';
import {
	bindPro,
	bindWhatPro,
	CSV_VALUATION_PRO_LEAD,
	isPro,
	openUpgradePage,
	proNotice,
	resetPro,
	SPONSORS,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
} from './pro';
import {
	BasesInventoryCatalogSettingTab,
	DEFAULT_SETTINGS,
	normalizeSettings,
	type BasesInventoryCatalogSettings,
} from './settings';
import { openWhatPro } from './what-pro';
import whatsNew from './whats-new.json';

export default class BasesInventoryCatalogPlugin extends Plugin {
	settings: BasesInventoryCatalogSettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: BasesInventoryCatalogSettingTab | null = null;
	private activeModal: BasesInventoryCatalogModal | null = null;

	async onload(): Promise<void> {
		this.hello = setupHello(this, whatsNew);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new BasesInventoryCatalogSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('package', 'Open Bases inventory catalog', () => {
			this.openInventoryModal();
		});

		this.addCommand({
			id: 'open-inventory-catalog',
			name: 'Open inventory catalog',
			callback: () => this.openInventoryModal(),
		});

		this.addCommand({
			id: 'log-sku-asset-note',
			name: 'Log new SKU asset note',
			callback: () => {
				void this.createSkuNote();
			},
		});

		this.addCommand({
			id: 'copy-inventory-summary',
			name: 'Copy inventory Markdown summary',
			callback: () => {
				void this.copyCurrentSummary();
			},
		});

		this.addCommand({
			id: 'export-pro-valuation-csv',
			name: 'Export Pro valuation CSV',
			callback: () => {
				void this.exportValuationCsv();
			},
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => {
				this.openWhatPro();
			},
		});

		this.registerMarkdownCodeBlockProcessor('bases-inventory-catalog', (source, el) => {
			const cfg = parseBaseInventoryConfig(source);
			const report = buildInventoryCatalogReport({
				notes: this.collectInventoryNotes(),
				viewName: cfg.viewName,
				scopeFolder: cfg.scopeFolder || this.settings.inventoryFolder,
				scopeTag: cfg.scopeTag || this.settings.scopeTag,
				locationFilter: cfg.locationFilter,
				skuPrefixFilter: cfg.skuPrefixFilter,
				categoryFilter: cfg.categoryFilter,
				lowStockThreshold: cfg.lowStockThreshold || this.settings.lowStockThreshold,
				currency: cfg.currency || this.settings.currency,
				referenceDateIso: new Date().toISOString().slice(0, 10),
				isPro: isPro(),
			});
			renderInventoryReport(el, report);
		});
	}

	onunload(): void {
		this.activeModal?.close();
		this.activeModal = null;
		resetPro();
		this.pro = null;
		this.hello = null;
		this.settingTab = null;
	}

	async loadSettings(): Promise<void> {
		const raw = (await this.loadData()) as Partial<BasesInventoryCatalogSettings> | null;
		this.settings = normalizeSettings(raw);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	openWhatPro(): void {
		openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
	}

	openInventoryModal(): void {
		this.activeModal?.close();
		const modal = new BasesInventoryCatalogModal(this.app, {
			getReport: (filters) => this.buildCurrentReport(filters),
			onCreateSku: () => this.createSkuNote(),
			onCopySummary: () => this.copyCurrentSummary(),
			onExportCsv: () => this.exportValuationCsv(),
		});
		this.activeModal = modal;
		modal.open();
	}

	collectInventoryNotes(): InventoryNote[] {
		const files = this.app.vault?.getMarkdownFiles?.() ?? [];
		return files.map((file: TFile) => {
			const cache = this.app.metadataCache?.getFileCache?.(file);
			const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
			const tags: string[] = [];
			if (Array.isArray(cache?.tags)) {
				for (const t of cache.tags) {
					if (typeof t?.tag === 'string') tags.push(t.tag);
				}
			}
			if (Array.isArray(fm.tags)) {
				for (const t of fm.tags) if (typeof t === 'string') tags.push(t);
			}
			return {
				path: file.path,
				title: file.basename,
				folder: file.parent?.path ?? '',
				tags,
				properties: fm,
			};
		});
	}

	buildCurrentReport(filters?: { locationFilter?: string; skuPrefixFilter?: string }): InventoryCatalogReport {
		return buildInventoryCatalogReport({
			notes: this.collectInventoryNotes(),
			scopeFolder: this.settings.inventoryFolder,
			scopeTag: this.settings.scopeTag,
			locationFilter: filters?.locationFilter ?? '',
			skuPrefixFilter: filters?.skuPrefixFilter ?? '',
			lowStockThreshold: this.settings.lowStockThreshold,
			currency: this.settings.currency,
			referenceDateIso: new Date().toISOString().slice(0, 10),
			isPro: isPro(),
		});
	}

	async createSkuNote(): Promise<void> {
		const folder = normalizePath(this.settings.inventoryFolder);
		if (!(await this.app.vault.adapter.exists(folder))) {
			await this.app.vault.createFolder(folder);
		}
		const stamp = Date.now().toString().slice(-4);
		const filePath = normalizePath(`${folder}/sku-${stamp}.md`);
		const content = [
			'---',
			`sku: SKU-${stamp}`,
			`location: ${this.settings.defaultLocation}`,
			`category: ${this.settings.defaultCategory}`,
			'supplier: Direct',
			'quantity: 10',
			`reorder_point: ${this.settings.lowStockThreshold}`,
			'unit_cost: 25',
			'unit_price: 55',
			'---',
			'',
			'# Asset SKU note',
			'',
			'Track serial numbers, shelf bins, and supplier notes here.',
			'',
		].join('\n');
		await this.app.vault.create(filePath, content);
		new Notice(`Created SKU asset note in ${filePath}`);
	}

	async copyCurrentSummary(): Promise<void> {
		const report = this.buildCurrentReport();
		if (!navigator?.clipboard?.writeText) {
			new Notice('Clipboard is unavailable in this environment.');
			return;
		}
		try {
			await navigator.clipboard.writeText(report.markdownReport);
			new Notice('Copied inventory summary to clipboard.');
		} catch {
			new Notice('Could not copy inventory summary to clipboard.');
		}
	}

	async exportValuationCsv(): Promise<void> {
		if (!isPro()) {
			proNotice(CSV_VALUATION_PRO_LEAD);
			return;
		}
		const report = this.buildCurrentReport();
		if (!report.csvContent) {
			new Notice('No inventory SKUs available to export.');
			return;
		}
		const folder = normalizePath(this.settings.exportFolder);
		if (!(await this.app.vault.adapter.exists(folder))) {
			await this.app.vault.createFolder(folder);
		}
		const iso = report.referenceDateIso;
		await this.app.vault.adapter.write(normalizePath(`${folder}/valuation-${iso}.csv`), report.csvContent);
		await this.app.vault.adapter.write(normalizePath(`${folder}/reorder-${iso}.md`), report.reorderMarkdown);
		new Notice(`Exported Pro valuation CSV and reorder sheet to ${folder}.`);
	}
}

export const NOTEMODS_TIER2_META = { cutoff: '2026-12-04T00:00:00Z', oneTimeTier: 690565, monthlyTier: 690564, oneTimeUsd: 29, monthlyUsd: 9 };
