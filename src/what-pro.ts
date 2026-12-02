import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import { buildInventoryCatalogReport, type InventoryNote } from './engine';
import { PRO_UI, SPONSORS } from './pro';
import { PRO_FEATURES } from './pro-features';

const SAMPLE_SKUS: InventoryNote[] = [
	{
		path: 'Inventory/sku-101.md',
		title: 'USB-C Dock',
		folder: 'Inventory',
		properties: {
			sku: 'HW-101',
			location: 'Warsaw Hub',
			category: 'Hardware',
			supplier: 'Nordic Parts',
			quantity: 3,
			reorder_point: 5,
			unit_cost: 42,
			unit_price: 79,
		},
	},
	{
		path: 'Inventory/sku-205.md',
		title: 'Mechanical Keycap Set',
		folder: 'Inventory',
		properties: {
			sku: 'KB-205',
			location: 'Berlin Depot',
			category: 'Accessories',
			supplier: 'KeyCraft',
			quantity: 24,
			reorder_point: 10,
			unit_cost: 18,
			unit_price: 45,
		},
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'warehouse-scale-catalog': (el) => {
		demoText(
			el,
			'Track up to 100 warehouse locations and 10,000 SKUs locally.',
			'Free cap: 3 locations / 100 SKUs | Pro cap: 100 locations / 10,000 SKUs',
		);
	},
	'valuation-margin-rollups': (el) => {
		const report = buildInventoryCatalogReport({ notes: SAMPLE_SKUS, isPro: true });
		const body = `Cost: $${report.totalCostValue.toFixed(2)} | Retail: $${report.totalRetailValue.toFixed(2)} | Margin: ${report.grossMarginPercent}% | Reorder est: $${report.reorderCostTotal.toFixed(2)}`;
		demoText(el, 'Full cost-vs-retail stock valuation and reorder cost summary.', body);
	},
	'vault-valuation-csv-export': (el) => {
		const report = buildInventoryCatalogReport({ notes: SAMPLE_SKUS, isPro: true });
		demoText(el, 'RFC-4180 valuation CSV written straight into your vault.', report.csvContent);
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
