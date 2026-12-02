export interface ProFeatureEntry {
	id: string;
	line: string;
	gate: {
		file: string;
		text: string;
	};
}

export const PRO_FEATURES: ProFeatureEntry[] = [
	{
		id: 'warehouse-scale-catalog',
		line: 'Track up to 100 locations and 10,000 SKUs beyond the 3-location and 100-SKU free cap.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (report.proNoticeNeeded && !isPro()) { proNotice(LARGE_CATALOG_PRO_LEAD); }',
		},
	},
	{
		id: 'valuation-margin-rollups',
		line: 'Compute cost-vs-retail valuation rollups, gross margin percentage, and reorder cost totals.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.showValuation && !isPro()) { proNotice(VALUATION_PRO_LEAD); }',
		},
	},
	{
		id: 'vault-valuation-csv-export',
		line: 'Write RFC-4180 valuation CSV ledgers and Markdown reorder sheets straight into your vault.',
		gate: {
			file: 'src/main.ts',
			text: 'if (!isPro()) { proNotice(CSV_VALUATION_PRO_LEAD); return; }',
		},
	},
];
