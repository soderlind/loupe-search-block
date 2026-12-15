# Loupe Search Block

Help visitors find the right content without leaving the page. Loupe Search Block adds live search, useful filters, and highlighted results to your WordPress site.

**New here? [Follow the step-by-step tutorial](TUTORIAL.md)** to build your first search page. No coding is needed for the basic setup.

[Quick start](#quick-start) · [Block settings](#block-settings) · [Styling](STYLING.md) · [Troubleshooting](TUTORIAL.md#troubleshooting) · [Developer notes](#developer-notes)

## See it in action

The demo shows live search, author and custom-field filters, a published-date range, sorting, and pagination.

https://github.com/user-attachments/assets/2a1d6865-4ebb-41eb-9a22-ca9ca5e46bdb

## What visitors can do

- **Search as they type.** Results update inside the block, with matching words highlighted.
- **Narrow the results.** Filter by content type, category, tag, custom taxonomy, author, or custom field.
- **Choose a date range.** Find content published between two dates.
- **Change the order.** Sort by relevance, newest, oldest, or title.
- **Browse more results.** Move between result pages without reloading the page.
- **Come back to the same search.** The search is kept in the page URL, so Back, reload, bookmarks and shared links show the same results, page and filters.

The checkbox filters are also called **facets**. Each value shows a matching-result count. You choose which filters visitors see. Ticking several values in one filter shows results matching any of them; ticking values in different filters shows results matching all of them.

A filter shows its 10 most common values (50 for a tree). When it has more, **Show all (N)** under it loads up to 1,000 values in a scrolling list with a box to filter them by name; **Show fewer** goes back. With more than 1,000 values a note says how many are shown. This needs Loupe Search 1.9.0 or later; older versions show no button.

Without JavaScript, the block still works as a standard search form. If Loupe Search's Search insights is enabled, only settled or submitted queries are counted, rather than every keystroke.

## Requirements

- WordPress 7.0 or later
- PHP 8.3 or later
- [Loupe Search](https://wordpress.org/plugins/loupe-search/) 1.4.0 or later, installed and active (1.9.0 or later for **Show all**)

Loupe Search builds the search index; this add-on provides the search block.

## Quick start

1. Install and activate **Loupe Search** and **Loupe Search Block**. Use the ready-to-install `loupe-search-block.zip` from [Releases](https://github.com/soderlind/loupe-search-block/releases), not GitHub's **Source code** ZIP.
2. Go to **Settings → Loupe Search → Fields**, choose the content types to search, and save your settings.
3. Open the **Dashboard** tab, click **Reindex now**, and keep it open until indexing finishes.
4. Create or edit a page. Click **+**, search for **Loupe Search**, and insert that block.
5. Publish the page, open it on the front end, and search for a word in your published content.

**Want author, date, or custom-field filters?** The [tutorial](TUTORIAL.md#4-enable-the-filters-you-need) walks through the field settings and block switches you need.

> Turning on a block switch does not enable a field in the search index. Mark the field **Indexable** and **Filterable** in Loupe Search, save, and reindex. Sorting requires **Sortable** too.

## Block settings

Select the block and open its settings sidebar. Settings are grouped in the **Search**, **Filters**, **Sorting**, and **Results** panels and apply to that block, so different pages can have different search experiences. When a filter needs a field setting in Loupe Search, the switch's help text says which one.

The editor canvas previews the search form and controls enabled for that block. The preview is not interactive; facet values appear after a visitor searches.

| Setting | Default | What it does |
| --- | --- | --- |
| Label | Search | Text above the search input |
| Placeholder | Search… | Hint shown inside the empty input |
| Results per page | 10 | Choose 1–50 in the editor |
| Keep search in the URL | On | Keeps the query, page, type, sort, dates and facets in the page URL. See [Search state in the URL](#search-state-in-the-url) |
| Post type filter | On | Lets visitors choose Posts, Pages, or another indexed content type; hidden if only one is indexed |
| Taxonomy facets | On | Checkbox filters for categories, tags, and custom taxonomies |
| Author filter | On | Checkbox filter showing author names |
| Custom field facets | On | Checkbox filters for other eligible filterable fields |
| Custom field checkboxes | All | Shown under **Custom field facets**. Tick the custom fields this block shows as facets. Only fields Loupe Search reports as Filterable are listed. **Reset to all fields** brings back the default, which also includes fields made filterable later |
| Filter heading | Empty | Heading above the facets, with a **Reset** button that clears all checked facets. Leave empty for no heading |
| Date filter | Off | Published **From** and **To** date inputs |
| Sort options | On | Offers the sort orders allowed by your field settings |
| Default sort | Relevance | Initial result order; falls back to Relevance if unavailable |
| Show excerpt | On | Shows a text snippet below each result |
| Highlight matches | On | Highlights matching words in titles and snippets |

You can also adjust alignment, spacing, and text/background colors with the editor's block controls, where supported by your theme.

**Why might a filter be missing?** It needs an eligible field marked **Filterable**, matching results, and its block switch enabled. With **All types** selected, a field must be available for *every* searched content type. [See the troubleshooting guide](TUTORIAL.md#troubleshooting).


### Search state in the URL

After each search the block updates the page URL with `history.replaceState`, so typing adds no history entries. Back from a result, reload, a bookmark or a shared link restores the search and runs it. Clearing the input removes the parameters. Other query parameters are kept.

| Parameter | Value |
| --- | --- |
| `lq` | The query. The server also reads it to fill in the input before the script runs |
| `lpage` | Result page, left out on page 1 |
| `ltype` | Post type, left out for All types |
| `lsort` | `newest`, `oldest`, `title_asc`, `title_desc` or `relevance`; left out when it is the block's default sort |
| `lfrom`, `lto` | Published date range, `YYYY-MM-DD` |
| `lf_<field>` | One parameter per checked facet value, e.g. `lf_taxonomy_category=Acc+Alpha&lf_taxonomy_category=News`. Values may contain commas, spaces and any characters |

Example: `/search/?lq=rett&ltype=post&lf_post_author=7&lpage=2`.

The names are prefixed with `l` so they never clash with WordPress query vars such as `s`, `page` or `order`. Values the block cannot use are ignored on load: unknown post types, sorts and facet fields, controls the block hides, invalid dates and pages below 1. A page beyond the last one is moved to the last page once the results load, and a page deeper than Loupe Search allows falls back to page 1.

Only the first block on a page with **Keep search in the URL** on uses the URL; other blocks keep their search to themselves. Turn the setting off for a block that should not touch the URL, for example a small search in a sidebar.

## Developer notes

The block name is `loupe-search/search`. The add-on communicates with Loupe Search through its public REST API only. See the [architecture decision](https://github.com/soderlind/loupe-search/blob/main/docs/adr/0002-search-block-ships-as-add-on.md).

### Translations

Norwegian Bokmål (`nb_NO`) is included for the editor and front end. Select **Norsk bokmål** under **Settings → General → Site Language** for visitors; the editor follows the user's profile language. Custom labels, placeholders, and field names are not translated automatically.

After changing translations, run `npm run i18n:build` to regenerate the bundled MO, PHP (`.l10n.php`) and JavaScript JSON files. After changing source strings, run `npm run build` and `npm run i18n:make-pot` first, then update the PO file.

<details>
<summary>Customize facet fields, labels and the REST URL with PHP</summary>

Add these filters in a custom plugin or your child theme:

```php
// Reorder or remove facet fields, e.g. a geo field that cannot be listed as values.
add_filter( 'loupe_search_block_facet_fields', function ( array $facets, array $filterable ) {
	return array_values( array_diff( $facets, [ 'my_geo_field' ] ) );
}, 10, 2 );

// Change a facet's heading.
add_filter( 'loupe_search_block_facet_label', function ( string $label, string $field ) {
	return 'loupe_color' === $field ? 'Colour' : $label;
}, 10, 2 );
```

Fields returned by `loupe_search_block_facet_fields` that are not **Filterable** are dropped.

Show a field as a two-level tree with `loupe_search_block_facet_trees` (field => separator). Index each post with every path and its parent, for example `Law` and `Law › Criminal law`. Children are indented under their parent and show only their last segment; checking a parent matches every post under it. A tree field asks for up to 50 values.

```php
add_filter( 'loupe_search_block_facet_trees', function ( array $trees ) {
	$trees['my_subject_paths'] = ' › ';
	return $trees;
} );
```

Add label/value lines under each result with `loupe_search_block_hit_meta`. Lines with an empty value are skipped. The block hooks into the search response only when this filter is in use.

```php
add_filter( 'loupe_search_block_hit_meta', function ( array $lines, int $post_id ) {
	$lines[] = [ 'label' => 'Price', 'value' => (string) get_post_meta( $post_id, 'price', true ) ];
	return $lines;
}, 10, 2 );
```

Change the REST URL the block searches with `loupe_search_block_rest_url`, for example to add a language parameter. [Loupe Search Multilingual](https://github.com/soderlind/loupe-search-multilingual) uses it so visitors only find posts in the page's language.

```php
add_filter( 'loupe_search_block_rest_url', function ( string $url ) {
	return add_query_arg( 'lang', 'de', $url );
} );
```

</details>

<details>
<summary>Build and test from source</summary>

```sh
npm install
composer install
npm run build      # or: npm start
npm test           # Jest
composer test      # PHPUnit
npm run lint:js
npm run test:acceptance   # Playwright, see tests/acceptance/CRITERIA.md
```

The acceptance suite runs against a Local site and seeds its own fixtures. See [tests/acceptance/CRITERIA.md](tests/acceptance/CRITERIA.md) for the environment it expects.

</details>

## License

GPL-2.0-or-later. See [LICENSE](LICENSE).

## AI contribution attribution

AI-assisted contributions carry a trailer in this format:

`Assisted-by: AGENT_NAME:MODEL_VERSION [TOOL1] [TOOL2]`

List only specialized analysis tools, not basic tools such as git, editors or compilers.
