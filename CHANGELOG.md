# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.6.0] - 2026-12-15

### Added
- **Show all (N)** under a facet with more values than shown. It loads up to 1,000 values in a scrolling list with a box to filter them by name; **Show fewer** goes back to the 10 most common (50 for a tree). When there are more than 1,000 values, a note says how many are shown. Needs Loupe Search 1.9.0, which reports each facet's `total`; with older versions no button is shown.

## [1.5.0] - 2026-12-15

### Added
- The search is kept in the page URL with `history.replaceState`: `lq` (query), `lpage`, `ltype`, `lsort`, `lfrom`, `lto` and one `lf_<field>=<value>` per checked facet value. On load the block restores the search and runs it, so Back, reload, bookmarks and shared links show the same results. Invalid values are ignored and a page beyond the last one is clamped. Clearing the query removes the parameters.
- The server fills in the search input from `lq`, so there is no empty input before the script runs.
- **Keep search in the URL** setting (`syncUrl`, on by default). Only the first block on a page with the setting on uses the URL.

### Fixed
- Result numbering on page 2 and later: the results list also sets `counter-reset: list-item <start − 1>`, because Chrome does not recount list items when only `ol[start]` changes.

## [1.4.0] - 2026-12-09

### Added
- **Filter heading** setting: a heading above the facets with a **Reset** button that clears all checked facets.
- `loupe_search_block_facet_trees` filter to show a facet as a two-level tree (parents with indented children).
- `loupe_search_block_hit_meta` filter to add label/value lines under each result.
- The results list's `start` attribute follows the page, so numbering with `counter(list-item)` continues across pages.

## [1.3.3] - 2026-12-04

### Changed

- Tested up to WordPress 7.2.

## [1.3.2] - 2026-11-23

### Fixed
- Include compiled block assets in GitHub source archives so Composer installs can register the block.

## [1.3.1] - 2026-11-21

### Fixed
- Checking a facet value no longer hides the field's other values, so several values in one facet can be combined (OR). Counts for a field with a selection ignore that field's own selection.

### Added
- Playwright acceptance suite (`npm run test:acceptance`) covering search, sorting, the date range, pagination, facets, block settings and the editor.

## [1.3.0] - 2026-11-15

### Added
- `loupe_search_block_rest_url` filter for the REST URL the block searches, so add-ons such as Loupe Search Multilingual can add a language parameter.

## [1.2.0] - 2026-11-13

### Changed
- Requires WordPress 7.0 or later.

## [1.1.3] - 2026-10-28

### Added
- Norwegian Bokmål translations for the editor and front end, bundled with the plugin.

## [1.1.2] - 2026-10-28

### Added
- Editor canvas preview shows the search controls enabled for each block. Facet values remain dynamic and load after searching.

### Changed
- Calmer block settings: separate *Filters* and *Sorting* panels, shorter switch labels, and setup hints shown as help text instead of info boxes. Custom field checkboxes are indented under their switch. No attribute changes; existing blocks are unaffected.

## [1.1.1] - 2026-10-28

### Added
- Block setting *Custom fields*: choose which filterable custom fields each block shows as facets. Blocks without a saved choice keep showing every eligible field. Taxonomy and author facets are unchanged.

### Changed
- README rewritten and a step-by-step tutorial (TUTORIAL.md) added.

## [1.1.0] - 2026-10-28

### Added
- Author facet, labelled with author names. Needs *Post Author* (`post_author`) to be *Filterable*.
- Facets for custom taxonomies and for every other *Filterable* field, such as custom fields.
- *Published* date range filter (From / To). Needs `post_date` to be *Filterable*. Off by default.
- Block settings: *Show author filter* (on), *Show custom field facets* (on), *Show date filter* (off). *Show category and tag facets* is now *Show taxonomy facets*.
- Filters `loupe_search_block_facet_fields` and `loupe_search_block_facet_label`.

### Fixed
- Handle custom field names that match inherited JavaScript properties.
- Offer post-prefixed custom fields without exposing core post fields as facets.
- Resolve author labels without a 500-author cutoff.

Completes the filters requested in [soderlind/loupe-search#71](https://github.com/soderlind/loupe-search/issues/71).

## [1.0.0] - 2026-10-27

### Added
- `loupe-search/search` block (Interactivity API): search as you type, with results, pagination, a post type filter, category and tag facets, and sorting (Relevance, Newest, Oldest, Title A–Z, Title Z–A) inside the block.
- Facets and sort options follow Loupe Search's *Filterable* and *Sortable* field settings, read from its public `GET /search-fields` route.
- Highlighted snippets around matched words; the plain excerpt is used when the match is not in the content.
- Plain `?s=` search form fallback without JavaScript.
- Only the settled or submitted query is counted in Loupe Search's Search insights.

Requires Loupe Search 1.4.0 or later. See [soderlind/loupe-search#71](https://github.com/soderlind/loupe-search/issues/71).

[1.3.0]: https://github.com/soderlind/loupe-search-block/compare/1.2.0...1.3.0
[1.2.0]: https://github.com/soderlind/loupe-search-block/compare/1.1.3...1.2.0
[1.1.3]: https://github.com/soderlind/loupe-search-block/compare/1.1.2...1.1.3
[1.1.2]: https://github.com/soderlind/loupe-search-block/compare/1.1.1...1.1.2
[1.1.1]: https://github.com/soderlind/loupe-search-block/compare/1.1.0...1.1.1
[1.1.0]: https://github.com/soderlind/loupe-search-block/compare/1.0.0...1.1.0
[1.0.0]: https://github.com/soderlind/loupe-search-block/releases/tag/1.0.0
