import { describe, expect, it, vi } from 'vitest';
import { App, type PluginManifest } from 'obsidian';
import BasesInventoryCatalogPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { ONE_TIME_SPONSOR_URL, MONTHLY_SPONSOR_URL, PRO_UI } from '../src/pro';
import { renderInventoryReport } from '../src/modal';
import { buildInventoryCatalogReport } from '../src/engine';

const MANIFEST: PluginManifest = {
	id: 'bases-inventory-catalog',
	name: 'Bases Inventory Catalog',
	version: '1.0.0',
	minAppVersion: '1.13.4',
	description: 'Asset and inventory tracker over Bases files',
	author: 'Michael Lip',
	isDesktopOnly: false,
};

describe('bases-inventory-catalog plugin lifecycle and UI', () => {
	it('normalizes settings within safe bounds', () => {
		const norm = normalizeSettings({
			lowStockThreshold: -10,
			currency: 'eur',
			scopeTag: '#stock',
		});
		expect(norm.lowStockThreshold).toBe(0);
		expect(norm.currency).toBe('EUR');
		expect(norm.scopeTag).toBe('stock');
		expect(norm.exportFolder).toBe(DEFAULT_SETTINGS.exportFolder);
	});

	it('exposes native GitHub Sponsors tier URLs and Tier 2 pricing copy', () => {
		expect(ONE_TIME_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564',
		);
		expect(PRO_UI.priceText).toContain('$29 once (Tier 2, next $49, final $79) or $9 a month');
	});

	it('loads and unloads cleanly with commands and code block processor registered', async () => {
		const app = new App();
		const plugin = new BasesInventoryCatalogPlugin(app, MANIFEST);
		const cmdSpy = vi.spyOn(plugin, 'addCommand');
		const cbSpy = vi.spyOn(plugin, 'registerMarkdownCodeBlockProcessor');
		await plugin.onload();
		expect(cmdSpy).toHaveBeenCalled();
		expect(cbSpy).toHaveBeenCalledWith('bases-inventory-catalog', expect.any(Function));
		plugin.onunload();
		expect(plugin.pro).toBeNull();
	});

	it('renders KPI cards, alert rows, and location rollups into the DOM', () => {
		const report = buildInventoryCatalogReport({
			notes: [
				{
					path: 'Inventory/a.md',
					title: 'USB-C Dock',
					properties: { sku: 'HW-101', location: 'Warsaw Hub', quantity: 2, reorder_point: 5, unit_cost: 40 },
				},
			],
			isPro: true,
		});
		const host = document.createElement('div');
		renderInventoryReport(host, report);
		expect(host.querySelectorAll('.bic-kpi-card').length).toBe(4);
		expect(host.querySelectorAll('.bic-item-row').length).toBe(1);
		expect(host.querySelectorAll('.bic-location-row').length).toBe(1);
	});

	it('renders empty state notice when no SKU rows exist', () => {
		const report = buildInventoryCatalogReport({ notes: [] });
		const host = document.createElement('div');
		renderInventoryReport(host, report);
		expect(host.querySelector('.bic-empty')).not.toBeNull();
	});

	it('renders free tier cap banner when proNoticeNeeded is true', () => {
		const notes = ['L1', 'L2', 'L3', 'L4'].map((loc, idx) => ({
			path: `Inventory/${idx}.md`,
			title: `Item ${idx}`,
			properties: { sku: `SKU-${idx}`, location: loc, quantity: 10 },
		}));
		const report = buildInventoryCatalogReport({ notes, isPro: false });
		const host = document.createElement('div');
		renderInventoryReport(host, report);
		expect(host.querySelector('.bic-banner')).not.toBeNull();
	});
});
