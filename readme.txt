=== Loupe Search Block ===
Contributors: perssoderlind
Tags: search, block, live search, facets, loupe
Requires at least: 7.0
Tested up to: 7.2
Requires PHP: 8.3
Requires Plugins: loupe-search
Stable tag: 1.6.0
License: GPL-2.0-or-later
License URI: http://www.gnu.org/licenses/gpl-2.0.txt

A search block for Loupe Search: live results as you type, a post type filter, taxonomy, author and custom-field facets, a date filter, and sorting.

== Description ==

Loupe Search Block is an add-on to [Loupe Search](https://wordpress.org/plugins/loupe-search/). It adds a **Loupe Search** block that searches your site as visitors type and shows the results inside the block.

**Features**

* Search as you type, with results, facets, sorting and pagination inside the block.
* Post type filter for every post type Loupe Search indexes.
* Taxonomy facets (categories, tags and custom taxonomies) with result counts, for fields marked *Filterable* in Settings → Loupe Search.
* Author facet with author names, when *Post Author* is *Filterable*.
* Facets for any other *Filterable* field, such as a custom field. Choose which custom fields each block shows.
* Published date range filter (From / To), when `post_date` is *Filterable*. Off by default.
* Sort by relevance, newest, oldest, or title A–Z / Z–A. Only sort options allowed in Settings → Loupe Search are shown.
* Highlighted snippets around the matched words.
* The search is kept in the page URL (`lq`, `lpage`, `ltype`, `lsort`, `lfrom`, `lto`, `lf_<field>`), so Back, reload and shared links show the same results. Turn it off with the block's *Keep search in the URL* setting.
* Works without JavaScript: the block falls back to a plain search form.
* Only the query a visitor settles on is counted in Loupe Search's Search insights.

The block uses Loupe Search's public REST API only.

== Installation ==

1. Install and activate Loupe Search 1.4.0 or later, and reindex.
2. Install and activate Loupe Search Block.
3. Add the **Loupe Search** block to a page or template.

== Frequently Asked Questions ==

= Why don't I see a facet or the date filter? =

Facets and the date filter are shown only for fields marked *Filterable* in Settings → Loupe Search → Fields (for example *Post Author*, `post_date` or a custom field), and only when enabled in the block settings. Reindex after changing fields. When “All types” is selected, a facet is shown only if every searched post type allows it.

= Why are the title sort options missing? =

Title sorting needs `post_title` to be *Sortable* in Settings → Loupe Search → Fields, and date sorting needs `post_date`.

= Does the block count searches in Search insights? =

Yes, if Search insights is enabled in Loupe Search. Only the query a visitor settles on, or submits with Enter, is counted.

= Which URL parameters does the block use? =

`lq` (query), `lpage` (page), `ltype` (post type), `lsort` (sort), `lfrom` and `lto` (dates), and one `lf_<field>=<value>` per checked facet value. They never clash with WordPress query vars. The URL is updated with `history.replaceState`, so searching adds no history entries. Only the first block on a page uses the URL.

== Changelog ==

= 1.6.0 =
* New: *Show all (N)* under a facet with more values than shown: up to 1,000 values in a scrolling list with a filter box. Needs Loupe Search 1.9.0 or later.

= 1.5.0 =
* New: the search (query, page, post type, sort, dates and facets) is kept in the page URL, so Back, reload and shared links restore it. The query is filled in on the server.
* New: *Keep search in the URL* block setting (`syncUrl`), on by default.
* Fix: result numbers on page 2 and later no longer show 1–10 in Chrome when the list items are reused.

= 1.4.0 =
* New: Filter heading setting with a Reset button that clears all checked facets.
* New: `loupe_search_block_facet_trees` filter to show a facet as a two-level tree.
* New: `loupe_search_block_hit_meta` filter to add label/value lines under each result.
* New: result numbering continues across pages (`ol[start]`).

= 1.3.3 =
* Tested up to WordPress 7.2.

= 1.3.2 =
* Fix: include compiled block assets in GitHub source archives so Composer installs can register the block.

= 1.3.1 =
* Fix: checking a facet value no longer hides the field's other values, so several values in one facet can be combined. Counts for a field with a selection ignore that field's own selection.
* New Playwright acceptance suite (npm run test:acceptance) covering search, sorting, the date range, pagination, facets, block settings and the editor.

= 1.3.0 =
* New filter `loupe_search_block_rest_url` to change the REST URL the block searches. Loupe Search Multilingual uses it to search the page's language.

= 1.2.0 =
* Requires WordPress 7.0 or later.

= 1.1.3 =
* Norwegian Bokmål translations for the editor and front end.

= 1.1.2 =
* Calmer block settings: separate Filters and Sorting panels, with setup hints as help text.
* Editor canvas preview shows the search controls enabled for each block. Facet values load after searching.

= 1.1.1 =
* Choose which custom fields each block shows as facets. Existing blocks keep showing every eligible field.
* README rewritten and a step-by-step tutorial (TUTORIAL.md) added.

= 1.1.0 =
* Added author, custom-field and custom-taxonomy facets, and a Published date range filter.
* Added the `loupe_search_block_facet_fields` and `loupe_search_block_facet_label` filters.

= 1.0.0 =
* Initial release: live search block with post type filter, category and tag facets, sorting, highlighted snippets and pagination.
