import { describe, expect, it, vi } from 'vitest';
import { App, type PluginManifest } from 'obsidian';
import BasesInventoryCatalogPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { ONE_TIME_SPONSOR_URL, MONTHLY_SPONSOR_URL, PRO_UI } from '../src/pro';
import { TIER2_CUTOFF_MS, PRO_SPONSOR_CHECKOUT_URL_V2, PRO_MONTHLY_CHECKOUT_URL_V2 } from '../src/license/github';
import { PRO_VALUE_HEADLINE, PRO_SPONSOR_CHECKOUT_URL, PRO_MONTHLY_CHECKOUT_URL } from '../src/license/pro-value-card';
import { BasesInventoryCatalogModal, renderInventoryReport } from '../src/modal';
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
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565&frequency=one-time',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564&frequency=recurring',
		);
		expect(PRO_SPONSOR_CHECKOUT_URL_V2).toBe(ONE_TIME_SPONSOR_URL);
		expect(PRO_MONTHLY_CHECKOUT_URL_V2).toBe(MONTHLY_SPONSOR_URL);
		expect(PRO_SPONSOR_CHECKOUT_URL).toBe(ONE_TIME_SPONSOR_URL);
		expect(PRO_MONTHLY_CHECKOUT_URL).toBe(MONTHLY_SPONSOR_URL);
		expect(TIER2_CUTOFF_MS).toBe(Date.parse('2026-12-04T00:00:00Z'));
		expect(PRO_VALUE_HEADLINE).toContain('278+');
		expect(PRO_UI.priceText).toContain('$29 once (Tier 2, next $49, final $79) or $9/mo (cancel anytime)');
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
		expect(host.querySelector('.bic-banner')?.getAttribute('role')).toBe('note');
		expect(host.querySelector('[role="region"][aria-label="Inventory summary metrics"]')).not.toBeNull();
		expect(host.querySelectorAll('[role="listitem"]').length).toBeGreaterThan(0);
	});

	it('wires filter aria-labels, live status, aria-pressed, and keyboard shortcuts in modal', async () => {
		const app = new App();
		const report = buildInventoryCatalogReport({ notes: [] });
		const onCopy = vi.fn().mockResolvedValue(undefined);
		const modal = new BasesInventoryCatalogModal(app, {
			getReport: () => report,
			onCreateSku: vi.fn().mockResolvedValue(undefined),
			onCopySummary: onCopy,
			onExportCsv: vi.fn().mockResolvedValue(undefined),
		});
		modal.onOpen();
		expect(modal.contentEl.querySelector('[role="status"][aria-live="polite"]')).not.toBeNull();
		expect(modal.contentEl.querySelector('input[aria-label="Filter by SKU prefix"]')).not.toBeNull();
		expect(modal.contentEl.querySelector('input[aria-label="Filter by location"]')).not.toBeNull();
		const valBtn = modal.contentEl.querySelector('button[aria-pressed]') as HTMLButtonElement | null;
		expect(valBtn?.getAttribute('aria-pressed')).toBe('false');
		modal.contentEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true }));
		expect(valBtn?.getAttribute('aria-pressed')).toBe('true');
		modal.contentEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));
		await Promise.resolve();
		expect(onCopy).toHaveBeenCalledTimes(1);
		modal.onClose();
		expect(modal.contentEl.childElementCount).toBe(0);
	});

	it('guards null metadata cache in collectInventoryNotes', () => {
		const app = new App();
		const plugin = new BasesInventoryCatalogPlugin(app, MANIFEST);
		vi.spyOn(app.vault, 'getMarkdownFiles').mockReturnValue([
			{ path: 'Inventory/empty.md', basename: 'empty', parent: null } as unknown as never,
		]);
		vi.spyOn(app.metadataCache, 'getFileCache').mockReturnValue(null);
		const notes = plugin.collectInventoryNotes();
		expect(notes).toHaveLength(1);
		expect(notes[0]?.folder).toBe('');
		expect(notes[0]?.tags).toEqual([]);
	});
});
