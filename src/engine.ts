export type StockHealth = 'out-of-stock' | 'low-stock' | 'healthy' | 'overstock';

export interface InventoryNote {
	path: string;
	title: string;
	folder?: string;
	tags?: string[];
	properties?: Record<string, unknown>;
}

export interface BaseInventoryConfig {
	viewName: string;
	scopeFolder: string;
	scopeTag: string;
	locationFilter: string;
	skuPrefixFilter: string;
	categoryFilter: string;
	lowStockThreshold: number;
	currency: string;
}

export interface InventoryItem {
	path: string;
	sku: string;
	name: string;
	location: string;
	category: string;
	supplier: string;
	quantity: number;
	reorderPoint: number;
	maxStock: number;
	unitCost: number;
	unitPrice: number;
	costValue: number;
	retailValue: number;
	reorderQty: number;
	reorderCost: number;
	health: StockHealth;
}

export interface LocationSummary {
	location: string;
	skuCount: number;
	totalUnits: number;
	lowStockCount: number;
	outOfStockCount: number;
	costValue: number;
	retailValue: number;
}

export interface InventoryFilterOptions {
	location?: string;
	skuPrefix?: string;
	category?: string;
	health?: StockHealth | 'all';
}

export interface InventoryReportInput {
	notes: InventoryNote[];
	viewName?: string;
	scopeFolder?: string;
	scopeTag?: string;
	locationFilter?: string;
	skuPrefixFilter?: string;
	categoryFilter?: string;
	healthFilter?: StockHealth | 'all';
	lowStockThreshold?: number;
	currency?: string;
	referenceDateIso?: string;
	isPro?: boolean;
}

export interface InventoryCatalogReport {
	viewName: string;
	referenceDateIso: string;
	currency: string;
	skuCount: number;
	locationCount: number;
	totalUnits: number;
	lowStockCount: number;
	outOfStockCount: number;
	totalCostValue: number;
	totalRetailValue: number;
	grossMarginPercent: number;
	reorderCostTotal: number;
	items: InventoryItem[];
	alertQueue: InventoryItem[];
	locations: LocationSummary[];
	truncated: boolean;
	proNoticeNeeded: boolean;
	markdownReport: string;
	csvContent: string;
	reorderMarkdown: string;
}

export const FREE_MAX_LOCATIONS = 3;
export const FREE_MAX_SKUS = 100;
export const PRO_MAX_LOCATIONS = 100;
export const PRO_MAX_SKUS = 10000;

export function roundMoney(value: number): number {
	if (!Number.isFinite(value)) return 0;
	return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number, currency = 'USD'): string {
	const code = (currency || 'USD').trim().toUpperCase().slice(0, 3) || 'USD';
	const sym: Record<string, string> = { USD: '$', EUR: '€', GBP: '£' };
	const fixed = roundMoney(amount).toFixed(2);
	return sym[code] ? `${sym[code]}${fixed}` : `${code} ${fixed}`;
}

export function classifyStockHealth(
	quantity: number,
	reorderPoint: number,
	maxStock = 0,
): StockHealth {
	if (quantity <= 0) return 'out-of-stock';
	if (quantity <= reorderPoint) return 'low-stock';
	if (maxStock > 0 && quantity > maxStock) return 'overstock';
	return 'healthy';
}

export function matchesInventoryFilter(
	item: Pick<InventoryItem, 'sku' | 'location' | 'category' | 'health'>,
	filter: InventoryFilterOptions,
): boolean {
	if (filter.location && filter.location.trim()) {
		const target = filter.location.trim().toLowerCase();
		if (!item.location.toLowerCase().includes(target)) return false;
	}
	if (filter.skuPrefix && filter.skuPrefix.trim()) {
		const prefix = filter.skuPrefix.trim().toUpperCase();
		if (!item.sku.toUpperCase().startsWith(prefix)) return false;
	}
	if (filter.category && filter.category.trim()) {
		const cat = filter.category.trim().toLowerCase();
		if (item.category.toLowerCase() !== cat) return false;
	}
	if (filter.health && filter.health !== 'all') {
		if (item.health !== filter.health) return false;
	}
	return true;
}

export function parseBaseInventoryConfig(source: string): BaseInventoryConfig {
	const cfg: BaseInventoryConfig = {
		viewName: 'Inventory catalog',
		scopeFolder: '',
		scopeTag: '',
		locationFilter: '',
		skuPrefixFilter: '',
		categoryFilter: '',
		lowStockThreshold: 5,
		currency: 'USD',
	};
	for (const rawLine of source.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line || line.startsWith('#')) continue;
		const folderMatch = /file\.inFolder\(["']([^"']+)["']\)/.exec(line);
		if (folderMatch?.[1]) cfg.scopeFolder = folderMatch[1].trim();
		const tagMatch = /file\.hasTag\(["']#?([^"']+)["']\)/.exec(line);
		if (tagMatch?.[1]) cfg.scopeTag = tagMatch[1].trim();

		const kv = /^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/.exec(line);
		if (!kv) continue;
		const key = kv[1]?.toLowerCase() ?? '';
		const val = (kv[2] ?? '').trim().replace(/^["']|["']$/g, '');
		if (key === 'name' || key === 'view_name') cfg.viewName = val || cfg.viewName;
		else if (key === 'folder' || key === 'scope_folder') cfg.scopeFolder = val;
		else if (key === 'tag' || key === 'scope_tag') cfg.scopeTag = val.replace(/^#/, '');
		else if (key === 'location' || key === 'location_filter') cfg.locationFilter = val;
		else if (key === 'sku_prefix' || key === 'sku') cfg.skuPrefixFilter = val.toUpperCase();
		else if (key === 'category') cfg.categoryFilter = val;
		else if (key === 'currency') cfg.currency = val.toUpperCase().slice(0, 3) || 'USD';
		else if (key === 'low_stock_threshold' || key === 'reorder_point') {
			const n = Number(val);
			if (Number.isFinite(n)) cfg.lowStockThreshold = Math.max(0, Math.min(10000, Math.round(n)));
		}
	}
	return cfg;
}

function escapeCsvCell(value: string | number): string {
	const str = String(value);
	if (/[",\r\n]/.test(str)) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

function matchesScope(note: InventoryNote, scopeFolder: string, scopeTag: string): boolean {
	if (scopeFolder) {
		const norm = scopeFolder.replace(/^\/+|\/+$/g, '').toLowerCase();
		const nf = (note.folder ?? note.path.split('/').slice(0, -1).join('/')).toLowerCase();
		if (nf !== norm && !nf.startsWith(`${norm}/`)) return false;
	}
	if (scopeTag) {
		const target = scopeTag.replace(/^#/, '').toLowerCase();
		const tags = (note.tags ?? []).map((t) => t.replace(/^#/, '').toLowerCase());
		if (!tags.includes(target)) return false;
	}
	return true;
}

function toNum(v: unknown, fallback = 0): number {
	if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
	if (typeof v === 'string') {
		const cleaned = v.trim().replace(/^[$€£]\s*/, '').replace(/,/g, '');
		if (!cleaned) return fallback;
		const n = Number(cleaned);
		return Number.isFinite(n) ? n : fallback;
	}
	return fallback;
}

export function buildInventoryCatalogReport(input: InventoryReportInput): InventoryCatalogReport {
	const viewName = (input.viewName ?? 'Inventory catalog').trim() || 'Inventory catalog';
	const referenceDateIso = input.referenceDateIso ?? new Date().toISOString().slice(0, 10);
	const currency = (input.currency ?? 'USD').trim().toUpperCase().slice(0, 3) || 'USD';
	const scopeFolder = (input.scopeFolder ?? '').trim();
	const scopeTag = (input.scopeTag ?? '').trim();
	const lowStockThreshold = Math.max(0, Math.round(toNum(input.lowStockThreshold, 5)));
	const isPro = Boolean(input.isPro);

	const maxLocations = isPro ? PRO_MAX_LOCATIONS : FREE_MAX_LOCATIONS;
	const maxSkus = isPro ? PRO_MAX_SKUS : FREE_MAX_SKUS;

	const parsed: InventoryItem[] = [];
	for (const note of input.notes) {
		if (!matchesScope(note, scopeFolder, scopeTag)) continue;
		const props = note.properties ?? {};
		const skuRaw = props.sku ?? props.asset_id;
		const skuStr =
			typeof skuRaw === 'string'
				? skuRaw.trim()
				: typeof skuRaw === 'number' && Number.isFinite(skuRaw)
					? String(skuRaw)
					: '';
		if (!skuStr) continue;

		const sku = skuStr.toUpperCase();
		const name = typeof props.name === 'string' && props.name.trim() ? props.name.trim() : note.title;
		const location = typeof props.location === 'string' && props.location.trim() ? props.location.trim() : 'Main Warehouse';
		const category = typeof props.category === 'string' && props.category.trim() ? props.category.trim() : 'General';
		const supplier = typeof props.supplier === 'string' && props.supplier.trim() ? props.supplier.trim() : 'Unassigned';
		const quantity = Math.max(0, Math.round(toNum(props.quantity ?? props.stock ?? props.qty, 0)));
		const reorderPoint = Math.max(0, Math.round(toNum(props.reorder_point ?? props.min_stock, lowStockThreshold)));
		const maxStock = Math.max(0, Math.round(toNum(props.max_stock, 0)));
		const unitCost = Math.max(0, roundMoney(toNum(props.unit_cost ?? props.cost, 0)));
		const unitPrice = Math.max(0, roundMoney(toNum(props.unit_price ?? props.price, unitCost)));

		const health = classifyStockHealth(quantity, reorderPoint, maxStock);
		const targetStock = maxStock > reorderPoint ? maxStock : Math.max(reorderPoint * 2, reorderPoint + 5);
		const reorderQty = health === 'out-of-stock' || health === 'low-stock' ? Math.max(0, targetStock - quantity) : 0;
		const costValue = roundMoney(quantity * unitCost);
		const retailValue = roundMoney(quantity * unitPrice);
		const reorderCost = roundMoney(reorderQty * unitCost);

		const item: InventoryItem = {
			path: note.path,
			sku,
			name,
			location,
			category,
			supplier,
			quantity,
			reorderPoint,
			maxStock,
			unitCost,
			unitPrice,
			costValue,
			retailValue,
			reorderQty,
			reorderCost,
			health,
		};

		if (
			!matchesInventoryFilter(item, {
				location: input.locationFilter,
				skuPrefix: input.skuPrefixFilter,
				category: input.categoryFilter,
				health: input.healthFilter,
			})
		) {
			continue;
		}
		parsed.push(item);
	}

	parsed.sort((a, b) => a.location.localeCompare(b.location) || a.sku.localeCompare(b.sku));

	const distinctLocations = [...new Set(parsed.map((i) => i.location))];
	const truncated = distinctLocations.length > maxLocations || parsed.length > maxSkus;
	const allowedLocations = new Set(distinctLocations.slice(0, maxLocations));
	const items = parsed.filter((i) => allowedLocations.has(i.location)).slice(0, maxSkus);

	const locMap = new Map<string, LocationSummary>();
	let totalUnits = 0;
	let lowStockCount = 0;
	let outOfStockCount = 0;
	let totalCostValue = 0;
	let totalRetailValue = 0;
	let reorderCostTotal = 0;

	for (const item of items) {
		totalUnits += item.quantity;
		if (item.health === 'low-stock') lowStockCount += 1;
		if (item.health === 'out-of-stock') outOfStockCount += 1;
		totalCostValue = roundMoney(totalCostValue + item.costValue);
		totalRetailValue = roundMoney(totalRetailValue + item.retailValue);
		reorderCostTotal = roundMoney(reorderCostTotal + item.reorderCost);

		const loc = locMap.get(item.location);
		if (loc) {
			loc.skuCount += 1;
			loc.totalUnits += item.quantity;
			if (item.health === 'low-stock') loc.lowStockCount += 1;
			if (item.health === 'out-of-stock') loc.outOfStockCount += 1;
			loc.costValue = roundMoney(loc.costValue + item.costValue);
			loc.retailValue = roundMoney(loc.retailValue + item.retailValue);
		} else {
			locMap.set(item.location, {
				location: item.location,
				skuCount: 1,
				totalUnits: item.quantity,
				lowStockCount: item.health === 'low-stock' ? 1 : 0,
				outOfStockCount: item.health === 'out-of-stock' ? 1 : 0,
				costValue: item.costValue,
				retailValue: item.retailValue,
			});
		}
	}

	const locations = [...locMap.values()].sort((a, b) => a.location.localeCompare(b.location));
	const alertQueue = items
		.filter((i) => i.health === 'out-of-stock' || i.health === 'low-stock')
		.sort((a, b) => a.quantity - b.quantity || a.sku.localeCompare(b.sku));

	const grossMarginPercent =
		totalRetailValue > 0
			? Math.round((((totalRetailValue - totalCostValue) / totalRetailValue) * 100 + Number.EPSILON) * 10) / 10
			: 0;

	const mdLines: string[] = [
		`# ${viewName}`,
		'',
		`Snapshot date: ${referenceDateIso} (${currency})`,
		'',
		'| Metric | Value |',
		'| --- | --- |',
		`| Total SKUs | ${items.length} |`,
		`| Locations | ${locations.length} |`,
		`| Units on hand | ${totalUnits} |`,
		`| Low-stock alerts | ${lowStockCount + outOfStockCount} |`,
		`| Cost valuation | ${formatMoney(totalCostValue, currency)} |`,
	];

	if (alertQueue.length > 0) {
		mdLines.push('', '## Low-stock alerts', '', '| SKU | Name | Location | Qty | Reorder point | Status |', '| --- | --- | --- | ---: | ---: | --- |');
		for (const item of alertQueue) {
			mdLines.push(`| ${item.sku} | ${item.name} | ${item.location} | ${item.quantity} | ${item.reorderPoint} | ${item.health} |`);
		}
	}

	if (locations.length > 0) {
		mdLines.push('', '## Location rollups', '', '| Location | SKUs | Units | Alerts | Cost value |', '| --- | ---: | ---: | ---: | ---: |');
		for (const loc of locations) {
			mdLines.push(`| ${loc.location} | ${loc.skuCount} | ${loc.totalUnits} | ${loc.lowStockCount + loc.outOfStockCount} | ${formatMoney(loc.costValue, currency)} |`);
		}
	}

	let csvContent = '';
	let reorderMarkdown = '';
	if (isPro && items.length > 0) {
		const csvRows = [
			[
				'sku',
				'name',
				'location',
				'category',
				'supplier',
				'quantity',
				'reorder_point',
				'health',
				'unit_cost',
				'unit_price',
				'cost_value',
				'retail_value',
				'reorder_qty',
				'reorder_cost',
			].join(','),
		];
		for (const item of items) {
			csvRows.push(
				[
					escapeCsvCell(item.sku),
					escapeCsvCell(item.name),
					escapeCsvCell(item.location),
					escapeCsvCell(item.category),
					escapeCsvCell(item.supplier),
					item.quantity,
					item.reorderPoint,
					escapeCsvCell(item.health),
					item.unitCost.toFixed(2),
					item.unitPrice.toFixed(2),
					item.costValue.toFixed(2),
					item.retailValue.toFixed(2),
					item.reorderQty,
					item.reorderCost.toFixed(2),
				].join(','),
			);
		}
		csvContent = csvRows.join('\n');

		const roLines = [
			`# ${viewName} reorder sheet`,
			'',
			`Total cost value: ${formatMoney(totalCostValue, currency)} | Total retail value: ${formatMoney(totalRetailValue, currency)} | Gross margin: ${grossMarginPercent}% | Est. reorder cost: ${formatMoney(reorderCostTotal, currency)}`,
			'',
			'| SKU | Name | Supplier | On hand | Order qty | Est. cost |',
			'| --- | --- | --- | ---: | ---: | ---: |',
		];
		for (const item of alertQueue) {
			roLines.push(`| ${item.sku} | ${item.name} | ${item.supplier} | ${item.quantity} | ${item.reorderQty} | ${formatMoney(item.reorderCost, currency)} |`);
		}
		reorderMarkdown = roLines.join('\n');
	}

	return {
		viewName,
		referenceDateIso,
		currency,
		skuCount: items.length,
		locationCount: locations.length,
		totalUnits,
		lowStockCount,
		outOfStockCount,
		totalCostValue,
		totalRetailValue,
		grossMarginPercent,
		reorderCostTotal,
		items,
		alertQueue,
		locations,
		truncated,
		proNoticeNeeded: truncated && !isPro,
		markdownReport: mdLines.join('\n'),
		csvContent,
		reorderMarkdown,
	};
}
