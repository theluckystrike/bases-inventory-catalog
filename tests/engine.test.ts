import { describe, expect, it } from 'vitest';
import {
	buildInventoryCatalogReport,
	classifyStockHealth,
	formatMoney,
	FREE_MAX_LOCATIONS,
	FREE_MAX_SKUS,
	matchesInventoryFilter,
	parseBaseInventoryConfig,
	roundMoney,
	type InventoryNote,
} from '../src/engine';

describe('bases-inventory-catalog engine', () => {
	it('rounds monetary figures cleanly', () => {
		expect(roundMoney(19.995)).toBe(20);
		expect(roundMoney(Number.NaN)).toBe(0);
	});

	it('formats currency amounts with symbols or ISO codes', () => {
		expect(formatMoney(120, 'USD')).toBe('$120.00');
		expect(formatMoney(80.5, 'EUR')).toBe('€80.50');
		expect(formatMoney(50, 'GBP')).toBe('£50.00');
		expect(formatMoney(200, 'PLN')).toBe('PLN 200.00');
	});

	it('classifies out-of-stock, low-stock, healthy, and overstock items', () => {
		expect(classifyStockHealth(0, 5, 50)).toBe('out-of-stock');
		expect(classifyStockHealth(5, 5, 50)).toBe('low-stock');
		expect(classifyStockHealth(20, 5, 50)).toBe('healthy');
		expect(classifyStockHealth(60, 5, 50)).toBe('overstock');
	});

	it('filters items by SKU prefix, location, category, and stock health', () => {
		const item = { sku: 'HW-101', location: 'Warsaw Hub', category: 'Hardware', health: 'low-stock' as const };
		expect(matchesInventoryFilter(item, { skuPrefix: 'hw-' })).toBe(true);
		expect(matchesInventoryFilter(item, { skuPrefix: 'KB-' })).toBe(false);
		expect(matchesInventoryFilter(item, { location: 'warsaw' })).toBe(true);
		expect(matchesInventoryFilter(item, { location: 'berlin' })).toBe(false);
		expect(matchesInventoryFilter(item, { category: 'hardware' })).toBe(true);
		expect(matchesInventoryFilter(item, { health: 'low-stock' })).toBe(true);
		expect(matchesInventoryFilter(item, { health: 'healthy' })).toBe(false);
	});

	it('parses .base YAML filters and inventory defaults', () => {
		const cfg = parseBaseInventoryConfig([
			'name: Hardware Stock',
			'filter: file.inFolder("Inventory/HW") && file.hasTag("#stock")',
			'location: Warsaw',
			'sku_prefix: hw-',
			'category: Hardware',
			'low_stock_threshold: 8',
			'currency: eur',
		].join('\n'));
		expect(cfg.viewName).toBe('Hardware Stock');
		expect(cfg.scopeFolder).toBe('Inventory/HW');
		expect(cfg.scopeTag).toBe('stock');
		expect(cfg.locationFilter).toBe('Warsaw');
		expect(cfg.skuPrefixFilter).toBe('HW-');
		expect(cfg.categoryFilter).toBe('Hardware');
		expect(cfg.lowStockThreshold).toBe(8);
		expect(cfg.currency).toBe('EUR');
	});

	it('computes total units, cost valuation, retail valuation, and gross margin', () => {
		const report = buildInventoryCatalogReport({
			notes: [
				{ path: 'Inventory/a.md', title: 'Dock', properties: { sku: 'HW-1', location: 'Hub A', quantity: 10, unit_cost: 40, unit_price: 80 } },
				{ path: 'Inventory/b.md', title: 'Cable', properties: { sku: 'HW-2', location: 'Hub A', quantity: 20, unit_cost: 5, unit_price: 10 } },
			],
			referenceDateIso: '2026-12-02',
		});
		expect(report.skuCount).toBe(2);
		expect(report.totalUnits).toBe(30);
		expect(report.totalCostValue).toBe(500);
		expect(report.totalRetailValue).toBe(1000);
		expect(report.grossMarginPercent).toBe(50);
	});

	it('builds low-stock and out-of-stock alert queue sorted by urgency', () => {
		const report = buildInventoryCatalogReport({
			notes: [
				{ path: 'Inventory/a.md', title: 'Low', properties: { sku: 'A-1', quantity: 3, reorder_point: 5, unit_cost: 10 } },
				{ path: 'Inventory/b.md', title: 'Empty', properties: { sku: 'B-1', quantity: 0, reorder_point: 5, unit_cost: 20 } },
				{ path: 'Inventory/c.md', title: 'Full', properties: { sku: 'C-1', quantity: 40, reorder_point: 5, unit_cost: 10 } },
			],
		});
		expect(report.outOfStockCount).toBe(1);
		expect(report.lowStockCount).toBe(1);
		expect(report.alertQueue.map((i) => i.sku)).toEqual(['B-1', 'A-1']);
	});

	it('calculates reorder quantities and estimated reorder cost', () => {
		const report = buildInventoryCatalogReport({
			notes: [
				{ path: 'Inventory/a.md', title: 'Sensor', properties: { sku: 'S-1', quantity: 2, reorder_point: 5, max_stock: 20, unit_cost: 15 } },
			],
		});
		expect(report.items[0]?.reorderQty).toBe(18);
		expect(report.reorderCostTotal).toBe(270);
	});

	it('filters by folder and tag scope before aggregating', () => {
		const report = buildInventoryCatalogReport({
			notes: [
				{ path: 'Inventory/a.md', title: 'Keep', folder: 'Inventory', tags: ['#stock'], properties: { sku: 'K-1', quantity: 5 } },
				{ path: 'Other/b.md', title: 'Skip folder', folder: 'Other', tags: ['#stock'], properties: { sku: 'K-2', quantity: 5 } },
				{ path: 'Inventory/c.md', title: 'Skip tag', folder: 'Inventory', tags: [], properties: { sku: 'K-3', quantity: 5 } },
			],
			scopeFolder: 'Inventory',
			scopeTag: 'stock',
		});
		expect(report.skuCount).toBe(1);
	});

	it('applies SKU prefix and location filters in report builder', () => {
		const report = buildInventoryCatalogReport({
			notes: [
				{ path: 'Inventory/1.md', title: 'Dock', properties: { sku: 'HW-100', location: 'Warsaw', quantity: 10 } },
				{ path: 'Inventory/2.md', title: 'Dock', properties: { sku: 'HW-200', location: 'Berlin', quantity: 10 } },
				{ path: 'Inventory/3.md', title: 'Shirt', properties: { sku: 'AP-100', location: 'Warsaw', quantity: 10 } },
			],
			locationFilter: 'Warsaw',
			skuPrefixFilter: 'HW-',
		});
		expect(report.skuCount).toBe(1);
		expect(report.items[0]?.sku).toBe('HW-100');
	});

	it('enforces free cap of 3 locations and unlocks all locations in Pro', () => {
		const notes: InventoryNote[] = ['L1', 'L2', 'L3', 'L4'].map((loc, idx) => ({
			path: `Inventory/${idx}.md`,
			title: `Item ${idx}`,
			properties: { sku: `SKU-${idx}`, location: loc, quantity: 10, unit_cost: 10 },
		}));
		const freeRep = buildInventoryCatalogReport({ notes, isPro: false });
		expect(freeRep.locationCount).toBe(FREE_MAX_LOCATIONS);
		expect(freeRep.truncated).toBe(true);
		expect(freeRep.proNoticeNeeded).toBe(true);
		expect(freeRep.csvContent).toBe('');

		const proRep = buildInventoryCatalogReport({ notes, isPro: true });
		expect(proRep.locationCount).toBe(4);
		expect(proRep.truncated).toBe(false);
	});

	it('enforces free cap of 100 SKUs and unlocks full catalog in Pro', () => {
		const notes: InventoryNote[] = Array.from({ length: FREE_MAX_SKUS + 5 }, (_, i) => ({
			path: `Inventory/s-${i}.md`,
			title: `SKU ${i}`,
			properties: { sku: `SKU-${String(i).padStart(4, '0')}`, location: 'Hub', quantity: 4 },
		}));
		const freeRep = buildInventoryCatalogReport({ notes, isPro: false });
		expect(freeRep.skuCount).toBe(FREE_MAX_SKUS);
		expect(freeRep.truncated).toBe(true);
		const proRep = buildInventoryCatalogReport({ notes, isPro: true });
		expect(proRep.skuCount).toBe(FREE_MAX_SKUS + 5);
	});

	it('generates RFC-4180 escaped valuation CSV and reorder Markdown in Pro mode', () => {
		const report = buildInventoryCatalogReport({
			notes: [
				{
					path: 'Inventory/a.md',
					title: 'Hub, 10-Port',
					properties: { sku: 'HW-10', location: 'Warsaw, PL', supplier: 'Acme, Inc.', quantity: 2, reorder_point: 5, unit_cost: 30, unit_price: 60 },
				},
			],
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		expect(report.csvContent).toContain('"Hub, 10-Port"');
		expect(report.csvContent).toContain('"Warsaw, PL"');
		expect(report.reorderMarkdown).toContain('# Inventory catalog reorder sheet');
		expect(report.reorderMarkdown).toContain('HW-10');
	});

	it('skips notes without a sku or asset_id property', () => {
		const report = buildInventoryCatalogReport({
			notes: [{ path: 'Inventory/readme.md', title: 'Readme', properties: { quantity: 10 } }],
		});
		expect(report.skuCount).toBe(0);
	});

	it('supports asset_id alias for sku and stock alias for quantity', () => {
		const report = buildInventoryCatalogReport({
			notes: [{ path: 'Inventory/laptop.md', title: 'Laptop', properties: { asset_id: 'IT-001', stock: 3, cost: 800 } }],
		});
		expect(report.items[0]?.sku).toBe('IT-001');
		expect(report.items[0]?.quantity).toBe(3);
		expect(report.totalCostValue).toBe(2400);
	});

	it('handles empty catalog cleanly with zero totals', () => {
		const report = buildInventoryCatalogReport({ notes: [], referenceDateIso: '2026-12-02' });
		expect(report.skuCount).toBe(0);
		expect(report.totalUnits).toBe(0);
		expect(report.grossMarginPercent).toBe(0);
		expect(report.markdownReport).toContain('| Total SKUs | 0 |');
	});

	it('rolls up multi-SKU totals per warehouse location accurately', () => {
		const report = buildInventoryCatalogReport({
			notes: [
				{ path: 'Inventory/1.md', title: 'A', properties: { sku: 'A-1', location: 'East', quantity: 5, unit_cost: 10 } },
				{ path: 'Inventory/2.md', title: 'B', properties: { sku: 'A-2', location: 'East', quantity: 10, unit_cost: 20 } },
				{ path: 'Inventory/3.md', title: 'C', properties: { sku: 'B-1', location: 'West', quantity: 0, unit_cost: 15 } },
			],
		});
		expect(report.locations).toHaveLength(2);
		expect(report.locations[0]?.location).toBe('East');
		expect(report.locations[0]?.totalUnits).toBe(15);
		expect(report.locations[0]?.costValue).toBe(250);
		expect(report.locations[1]?.outOfStockCount).toBe(1);
	});

	it('falls back to unit_cost when unit_price is omitted', () => {
		const report = buildInventoryCatalogReport({
			notes: [{ path: 'Inventory/1.md', title: 'Part', properties: { sku: 'P-1', quantity: 4, unit_cost: 25 } }],
		});
		expect(report.totalRetailValue).toBe(100);
		expect(report.grossMarginPercent).toBe(0);
	});

	it('filters by stock health status cleanly', () => {
		const report = buildInventoryCatalogReport({
			notes: [
				{ path: 'Inventory/1.md', title: 'A', properties: { sku: 'A-1', quantity: 0, reorder_point: 5 } },
				{ path: 'Inventory/2.md', title: 'B', properties: { sku: 'B-1', quantity: 20, reorder_point: 5 } },
			],
			healthFilter: 'out-of-stock',
		});
		expect(report.skuCount).toBe(1);
		expect(report.items[0]?.sku).toBe('A-1');
	});

	it('clamps negative quantities and prices to zero', () => {
		const report = buildInventoryCatalogReport({
			notes: [{ path: 'Inventory/1.md', title: 'Bad', properties: { sku: 'BAD-1', quantity: -5, unit_cost: -10 } }],
		});
		expect(report.items[0]?.quantity).toBe(0);
		expect(report.items[0]?.unitCost).toBe(0);
		expect(report.items[0]?.health).toBe('out-of-stock');
	});

	it('accepts numeric SKUs and currency-formatted cost and quantity strings', () => {
		const report = buildInventoryCatalogReport({
			notes: [
				{
					path: 'Inventory/10042.md',
					title: 'CNC Spindle',
					properties: {
						sku: 10042,
						quantity: '1,200',
						unit_cost: '$1,250.50',
						unit_price: '$1,500.00',
					},
				},
			],
		});
		expect(report.skuCount).toBe(1);
		expect(report.items[0]?.sku).toBe('10042');
		expect(report.items[0]?.quantity).toBe(1200);
		expect(report.items[0]?.unitCost).toBe(1250.5);
		expect(report.items[0]?.unitPrice).toBe(1500);
		expect(report.totalCostValue).toBe(1500600);
	});
});
