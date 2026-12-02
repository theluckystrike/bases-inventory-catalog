import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import type BasesInventoryCatalogPlugin from './main';
import { PLUGIN_ID, PRO_UI } from './pro';

export interface BasesInventoryCatalogSettings {
	inventoryFolder: string;
	defaultLocation: string;
	defaultCategory: string;
	lowStockThreshold: number;
	currency: string;
	scopeTag: string;
	exportFolder: string;
}

export const DEFAULT_SETTINGS: BasesInventoryCatalogSettings = {
	inventoryFolder: 'Inventory',
	defaultLocation: 'Main Warehouse',
	defaultCategory: 'Hardware',
	lowStockThreshold: 5,
	currency: 'USD',
	scopeTag: '',
	exportFolder: 'Inventory-Exports',
};

export function normalizeSettings(
	raw: Partial<BasesInventoryCatalogSettings> | null | undefined,
): BasesInventoryCatalogSettings {
	const clampNum = (val: unknown, min: number, max: number, fallback: number): number => {
		const n = Number(val);
		return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
	};
	const pickStr = (val: unknown, fallback: string): string =>
		typeof val === 'string' && val.trim() ? val.trim() : fallback;

	return {
		inventoryFolder: pickStr(raw?.inventoryFolder, DEFAULT_SETTINGS.inventoryFolder),
		defaultLocation: pickStr(raw?.defaultLocation, DEFAULT_SETTINGS.defaultLocation),
		defaultCategory: pickStr(raw?.defaultCategory, DEFAULT_SETTINGS.defaultCategory),
		lowStockThreshold: Math.round(clampNum(raw?.lowStockThreshold, 0, 10000, DEFAULT_SETTINGS.lowStockThreshold)),
		currency: pickStr(raw?.currency, DEFAULT_SETTINGS.currency).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'USD',
		scopeTag: typeof raw?.scopeTag === 'string' ? raw.scopeTag.trim().replace(/^#/, '') : '',
		exportFolder: pickStr(raw?.exportFolder, DEFAULT_SETTINGS.exportFolder),
	};
}

const NUMERIC_KEYS = new Set(['lowStockThreshold']);

export class BasesInventoryCatalogSettingTab extends PluginSettingTab {
	private plugin: BasesInventoryCatalogPlugin;

	constructor(app: App, plugin: BasesInventoryCatalogPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				name: 'Inventory catalog defaults',
				items: [
					{
						name: 'Inventory folder',
						desc: 'Vault folder scanned for SKU asset notes and where new SKUs are created.',
						control: { type: 'text', key: 'inventoryFolder', placeholder: 'Inventory' },
					},
					{
						name: 'Default location',
						desc: 'Warehouse or room label assigned to newly logged SKU notes.',
						control: { type: 'text', key: 'defaultLocation', placeholder: 'Main Warehouse' },
					},
					{
						name: 'Default category',
						desc: 'Asset category prefilled on new SKU notes.',
						control: { type: 'text', key: 'defaultCategory', placeholder: 'Hardware' },
					},
					{
						name: 'Default low-stock threshold',
						desc: 'Fallback reorder point when a SKU note omits reorder_point.',
						control: { type: 'text', key: 'lowStockThreshold', placeholder: '5' },
					},
					{
						name: 'Valuation currency',
						desc: 'Three-letter currency code for cost and retail valuation (USD, EUR, GBP).',
						control: { type: 'text', key: 'currency', placeholder: 'USD' },
					},
					{
						name: 'Scope tag filter',
						desc: 'Optional tag required on scanned inventory notes.',
						control: { type: 'text', key: 'scopeTag', placeholder: 'inventory' },
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes valuation CSVs and reorder sheets.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'Inventory-Exports' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.proSummary,
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		const val = (this.plugin.settings as unknown as Record<string, unknown>)[key];
		if (NUMERIC_KEYS.has(key)) {
			return typeof val === 'number' ? String(val) : '';
		}
		return val;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const next: Record<string, unknown> = { ...this.plugin.settings, [key]: value };
		this.plugin.settings = normalizeSettings(next);
		await this.plugin.saveSettings();
	}
}
