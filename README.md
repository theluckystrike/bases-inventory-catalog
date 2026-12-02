# Bases Inventory Catalog

Bases Inventory Catalog turns Obsidian Bases `.base` files and Markdown frontmatter into a local asset and inventory tracker. You monitor SKU quantities, filter by location or SKU prefix, catch low-stock shortages early, and export valuation ledgers with zero cloud inventory lock-in and zero telemetry.

<img src="https://raw.githubusercontent.com/theluckystrike/bases-inventory-catalog/HEAD/docs/bases-inventory-catalog.gif" alt="Bases Inventory Catalog cycling through stock overview, SKU and location filters, and Pro valuation CSV export" width="720">

## Features

### Asset and inventory tracking over Bases rows

<img src="https://raw.githubusercontent.com/theluckystrike/bases-inventory-catalog/HEAD/docs/inventory-overview.png" alt="Bases Inventory Catalog modal showing total SKUs, units on hand, low-stock alerts, and cost valuation" width="720">

Hardware gear, studio supplies, and small-batch stock get lost fast when tracking lives in disconnected spreadsheets. Keeping asset records inside your vault means serial numbers, vendor contacts, and stock counts stay next to your operating notes.

Bases Inventory Catalog scans your `.base` filter expressions or folder and tag scopes directly inside Obsidian. It reads `sku` (or `asset_id`), `location`, `category`, `quantity`, `reorder_point`, `unit_cost`, and `unit_price` from frontmatter without altering your source notes.

The free MIT core tracks up to 3 locations and 100 SKUs, renders live `bases-inventory-catalog` code block embeds, and copies Markdown inventory summaries to your clipboard.

### Low-stock alerts with SKU and location filters

<img src="https://raw.githubusercontent.com/theluckystrike/bases-inventory-catalog/HEAD/docs/inventory-filters-alerts.png" alt="Bases Inventory Catalog live SKU prefix and location filter bar paired with an urgent low-stock alert queue" width="720">

Running out of a key component stalls fulfillment and forces expensive rush orders. Scrolling through long tables to spot items below their reorder threshold wastes time during weekly stock checks.

This plugin classifies every SKU as `out-of-stock`, `low-stock`, `healthy`, or `overstock` and sorts urgent shortages straight to the top of your alert queue. Filter live by SKU prefix (such as `HW-`) or warehouse location inside the modal or inside embedded `.base` views.

### Pro valuation rollups and CSV ledger export

<img src="https://raw.githubusercontent.com/theluckystrike/bases-inventory-catalog/HEAD/docs/inventory-pro-valuation.png" alt="Bases Inventory Catalog Pro cost-vs-retail valuation rollups, gross margin percentage, and RFC-4180 CSV export" width="720">

Auditing stock value across multiple warehouses or preparing a supplier purchase order takes clean cost-vs-retail math. Bookkeepers and ERP tools also expect clean CSV files instead of manual Markdown tables.

NoteMods Pro raises your workspace capacity from 3 locations and 100 SKUs to 100 locations and 10,000 SKUs. Pro computes full cost-vs-retail valuation, gross margin percentage, and estimated reorder spend, then writes RFC-4180 valuation CSVs and Markdown reorder sheets straight into your vault.

## Install

Install Bases Inventory Catalog directly from Obsidian or through BRAT while community directory review completes.

1. Open Settings, go to Community plugins, and turn off Restricted mode if prompted.
2. Search for Bases Inventory Catalog, select Install, and toggle Enable.
3. For early access through BRAT, add `theluckystrike/bases-inventory-catalog` in BRAT settings and enable the plugin.
4. Check the [NoteMods quick install guide](https://notemods.com/install-now/) for a step-by-step walkthrough.

## Usage

Open the command palette and run `Open inventory catalog`, or select the package icon in the left ribbon. The modal shows four KPI cards for total SKUs, units on hand, low-stock alerts, and cost valuation above the alert queue and location rollups.

Type into the SKU prefix or location filter boxes to narrow your view immediately. Select `Log SKU asset` to create a new frontmatter SKU note, or select `Copy Markdown` to copy the current inventory summary to your clipboard.

You can also embed a live stock dashboard in any note with a fenced `bases-inventory-catalog` code block supporting `.base` expressions like `file.inFolder("Inventory")` and `file.hasTag("#stock")`.

## Settings

Open Settings and select Bases Inventory Catalog to configure your defaults. Inventory folder sets where SKU notes are scanned and created, while Default location and Default category prefill new asset notes.

Default low-stock threshold sets the fallback reorder point when a SKU note omits `reorder_point`. Valuation currency sets your three-letter currency code (`USD`, `EUR`, `GBP`, or any ISO code), and Scope tag filter plus Export folder control filtering and Pro file output.

## FAQ

### Does Bases Inventory Catalog modify my existing notes

No. Scanning frontmatter, filtering SKUs, and computing valuation rollups are strictly read-only. The plugin only creates a new Markdown note when you log a SKU asset or export Pro valuation files.

### Which frontmatter fields are supported for stock items

Use `sku` (or `asset_id`), `location`, `category`, `supplier`, `quantity` (or `stock`), `reorder_point`, `max_stock`, `unit_cost`, and `unit_price`. If `unit_price` is omitted, retail valuation defaults to `unit_cost`.

### How are reorder quantities calculated

When an item drops to or below its `reorder_point`, the plugin calculates the units needed to reach `max_stock` (or twice the reorder point if `max_stock` is unset) and multiplies by `unit_cost` for your reorder sheet.

## NoteMods Pro

The free MIT core handles SKU tracking, low-stock and out-of-stock alerts, SKU prefix and location filters, and live embeds up to 3 locations and 100 SKUs with no account required. NoteMods Pro raises capacity to 100 locations and 10,000 SKUs, computes cost-vs-retail valuation with gross margin and reorder cost totals, and exports RFC-4180 valuation CSVs plus Markdown reorder sheets into your vault.

NoteMods Pro costs $29 once (Tier 2, next $49, final $79) or $9 a month, and one sponsorship turns on Pro across every NoteMods plugin.

- [Sponsor $29 once on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565) for lifetime Tier 2 Pro access.
- [Sponsor $9 a month on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564) for monthly Pro access.

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://notemods.com/pro/go?p=bases-inventory-catalog&s=readme. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, Bases Inventory Catalog makes no network requests. Sign in uses the GitHub device flow. Bases Inventory Catalog sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, Bases Inventory Catalog sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.

## Support

Report bugs or request inventory workflows on the [Bases Inventory Catalog GitHub repository](https://github.com/theluckystrike/bases-inventory-catalog/issues). Browse the full [NoteMods documentation](https://notemods.com/docs/bases-inventory-catalog/) and starter vault templates at [notemods.com](https://notemods.com/starter-vault/).
