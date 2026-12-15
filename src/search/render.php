<?php
/**
 * Server render for the Loupe Search block.
 *
 * Without JavaScript the block is a plain search form that submits `?s=` to the
 * site's search page. The Interactivity API turns it into live search.
 *
 * @package Soderlind\Plugin\LoupeSearchBlock
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Block content.
 * @var WP_Block $block      Block instance.
 */

use Soderlind\Plugin\LoupeSearchBlock\Config;
use Soderlind\Plugin\LoupeSearchBlock\Url_State;

defined( 'ABSPATH' ) || exit;

if ( ! Config::loupe_available() ) {
	if ( current_user_can( 'activate_plugins' ) ) {
		printf(
			'<p %s>%s</p>',
			get_block_wrapper_attributes(), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
			esc_html__( 'The Loupe Search block needs the Loupe Search plugin to be active.', 'loupe-search-block' )
		);
	}
	return;
}

$loupe_types = Config::post_types();
$loupe_kinds = [];
if ( ! empty( $attributes[ 'showFacets' ] ) ) {
	$loupe_kinds[] = Config::KIND_TAXONOMY;
}
if ( ! empty( $attributes[ 'showAuthorFilter' ] ) ) {
	$loupe_kinds[] = Config::KIND_AUTHOR;
}
if ( ! empty( $attributes[ 'showCustomFields' ] ) ) {
	$loupe_kinds[] = Config::KIND_CUSTOM;
}
$loupe_profiles = Config::profiles( $loupe_types, $loupe_kinds, Config::custom_field_selection( $attributes[ 'customFields' ] ?? null ) );

$loupe_sort_labels = [
	'relevance'  => __( 'Relevance', 'loupe-search-block' ),
	'newest'     => __( 'Newest first', 'loupe-search-block' ),
	'oldest'     => __( 'Oldest first', 'loupe-search-block' ),
	'title_asc'  => __( 'Title A–Z', 'loupe-search-block' ),
	'title_desc' => __( 'Title Z–A', 'loupe-search-block' ),
];

$loupe_facet_fields = array_values( array_unique( array_merge( ...array_values( array_column( $loupe_profiles, 'facets' ) ) ) ) );
$loupe_facet_labels = Config::facet_labels( $loupe_facet_fields );
$loupe_facet_trees  = Config::facet_trees( $loupe_facet_fields );
$loupe_value_labels = [];
if ( in_array( Config::AUTHOR_FIELD, $loupe_facet_fields, true ) ) {
	$loupe_value_labels[ Config::AUTHOR_FIELD ] = (object) Config::author_names( array_keys( $loupe_types ) );
}

$loupe_default_sort = (string) ( $attributes[ 'defaultSort' ] ?? 'relevance' );
if ( ! in_array( $loupe_default_sort, $loupe_profiles[ 'all' ][ 'sorts' ], true ) ) {
	$loupe_default_sort = 'relevance';
}

$loupe_show_types  = ! empty( $attributes[ 'showTypeFilter' ] ) && count( $loupe_types ) > 1;
$loupe_show_sort   = ! empty( $attributes[ 'showSort' ] ) && count( $loupe_profiles[ 'all' ][ 'sorts' ] ) > 1;
$loupe_show_date   = ! empty( $attributes[ 'showDateFilter' ] ) && in_array( true, array_column( $loupe_profiles, 'date' ), true );
$loupe_label       = '' !== trim( (string) ( $attributes[ 'label' ] ?? '' ) ) ? (string) $attributes[ 'label' ] : __( 'Search', 'loupe-search-block' );
$loupe_placeholder = '' !== trim( (string) ( $attributes[ 'placeholder' ] ?? '' ) ) ? (string) $attributes[ 'placeholder' ] : __( 'Search…', 'loupe-search-block' );
$loupe_facet_title = trim( (string) ( $attributes[ 'facetHeading' ] ?? '' ) );
$loupe_uid         = wp_unique_id( 'loupe-search-' );
// Only the first block on a page keeps its search in the URL.
$loupe_sync_url = ( $attributes[ 'syncUrl' ] ?? true ) && Url_State::claim();
$loupe_query    = '';
// Read-only prefill of a public search, escaped on output; no nonce needed.
if ( $loupe_sync_url && isset( $_GET[ Url_State::QUERY_PARAM ] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	$loupe_query = Url_State::query( wp_unslash( $_GET[ Url_State::QUERY_PARAM ] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
}

wp_interactivity_state(
	'loupe-search/search',
	[
		/**
		 * Filters the REST URL the block searches, e.g. to add a language parameter.
		 *
		 * @since 1.3.0
		 * @param string $url REST URL of Loupe Search's POST /search endpoint.
		 */
		'restUrl' => (string) apply_filters( 'loupe_search_block_rest_url', rest_url( 'loupe-search/v1/search' ) ),
		'nonce'   => is_user_logged_in() ? wp_create_nonce( 'wp_rest' ) : '',
		'i18n'    => [
			/* translators: %d: number of search results. */
			'resultsOne'     => _n( '%d result', '%d results', 1, 'loupe-search-block' ),
			/* translators: %d: number of search results. */
			'resultsMany'    => _n( '%d result', '%d results', 2, 'loupe-search-block' ),
			'noResults'      => __( 'No results found.', 'loupe-search-block' ),
			'loading'        => __( 'Searching…', 'loupe-search-block' ),
			'error'          => __( 'Search is not available right now. Please try again.', 'loupe-search-block' ),
			/* translators: 1: current page number, 2: total number of pages. */
			'page'           => __( 'Page %1$d of %2$d', 'loupe-search-block' ),
			'untitled'       => __( '(no title)', 'loupe-search-block' ),
			/* translators: %d: number of values of a search filter. */
			'showAll'        => __( 'Show all (%d)', 'loupe-search-block' ),
			'showFewer'      => __( 'Show fewer', 'loupe-search-block' ),
			/* translators: %s: name of a search filter, e.g. Categories. */
			'filterFacet'    => __( 'Filter %s', 'loupe-search-block' ),
			/* translators: 1: number of values shown, 2: number of values of a search filter. */
			'facetTruncated' => __( 'Showing the %1$d most common of %2$d.', 'loupe-search-block' ),
		],
	]
);

$loupe_context = [
	'uid'         => $loupe_uid,
	'perPage'     => max( 1, min( 100, (int) ( $attributes[ 'perPage' ] ?? 10 ) ) ),
	'highlight'   => ! empty( $attributes[ 'highlight' ] ),
	'showExcerpt' => ! empty( $attributes[ 'showExcerpt' ] ),
	'showDate'    => $loupe_show_date,
	'showTypes'   => $loupe_show_types,
	'showSort'    => $loupe_show_sort,
	'syncUrl'     => $loupe_sync_url,
	'defaultSort' => $loupe_default_sort,
	'profiles'    => $loupe_profiles,
	'facetLabels' => (object) $loupe_facet_labels,
	'valueLabels' => (object) $loupe_value_labels,
	'facetTrees'  => (object) $loupe_facet_trees,
	'q'           => $loupe_query,
	'postType'    => 'all',
	'sort'        => $loupe_default_sort,
	'dateFrom'    => '',
	'dateTo'      => '',
	'page'        => 1,
	'selected'    => (object) [],
	'expanded'    => (object) [],
	'facetFilter' => (object) [],
	'results'     => [],
	'facetGroups' => [],
	'total'       => 0,
	'totalPages'  => 0,
	'loading'     => false,
	'error'       => false,
	'searched'    => false,
	'ready'       => false,
	'lastCounted' => '',
	'requestId'   => 0,
];

$loupe_wrapper = get_block_wrapper_attributes( [ 'class' => 'loupe-search-block' ] );
?>
<div
	<?php echo $loupe_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	data-wp-interactive="loupe-search/search"
	<?php echo wp_interactivity_data_wp_context( $loupe_context ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	data-wp-init="callbacks.init"
>
	<form
		class="loupe-search-block__form"
		role="search"
		method="get"
		action="<?php echo esc_url( home_url( '/' ) ); ?>"
		data-wp-on--submit="actions.submit"
	>
		<label class="loupe-search-block__label" for="<?php echo esc_attr( $loupe_uid ); ?>-q"><?php echo esc_html( $loupe_label ); ?></label>
		<div class="loupe-search-block__field">
			<input
				id="<?php echo esc_attr( $loupe_uid ); ?>-q"
				class="loupe-search-block__input"
				type="search"
				name="s"
				maxlength="<?php echo esc_attr( (string) Url_State::MAX_QUERY ); ?>"
				autocomplete="off"
				placeholder="<?php echo esc_attr( $loupe_placeholder ); ?>"
				aria-controls="<?php echo esc_attr( $loupe_uid ); ?>-results"
				data-wp-bind--value="context.q"
				data-wp-on--input="actions.input"
			/>
			<button type="submit" class="loupe-search-block__submit wp-element-button"><?php esc_html_e( 'Search', 'loupe-search-block' ); ?></button>
		</div>

		<?php if ( $loupe_show_types || $loupe_show_sort || $loupe_show_date ) : ?>
			<div class="loupe-search-block__controls" hidden data-wp-bind--hidden="!context.ready">
				<?php if ( $loupe_show_types ) : ?>
					<label class="loupe-search-block__control">
						<span><?php esc_html_e( 'Type', 'loupe-search-block' ); ?></span>
						<select data-wp-bind--value="context.postType" data-wp-on--change="actions.setPostType">
							<option value="all"><?php esc_html_e( 'All types', 'loupe-search-block' ); ?></option>
							<?php foreach ( $loupe_types as $loupe_type => $loupe_settings ) : ?>
								<option value="<?php echo esc_attr( $loupe_type ); ?>"><?php echo esc_html( $loupe_settings[ 'label' ] ); ?></option>
							<?php endforeach; ?>
						</select>
					</label>
				<?php endif; ?>
				<?php if ( $loupe_show_sort ) : ?>
					<label class="loupe-search-block__control">
						<span><?php esc_html_e( 'Sort by', 'loupe-search-block' ); ?></span>
						<select data-wp-bind--value="context.sort" data-wp-on--change="actions.setSort">
							<?php foreach ( $loupe_sort_labels as $loupe_sort => $loupe_sort_label ) : ?>
								<?php
								if ( ! in_array( $loupe_sort, $loupe_profiles[ 'all' ][ 'sorts' ], true ) ) {
									// Sorts that no post type allows are never offered.
									$loupe_any = false;
									foreach ( $loupe_profiles as $loupe_profile ) {
										$loupe_any = $loupe_any || in_array( $loupe_sort, $loupe_profile[ 'sorts' ], true );
									}
									if ( ! $loupe_any ) {
										continue;
									}
								}
								?>
								<option
									value="<?php echo esc_attr( $loupe_sort ); ?>"
									<?php selected( $loupe_sort, $loupe_default_sort ); ?>
									<?php echo wp_interactivity_data_wp_context( [ 'option' => $loupe_sort ] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
									data-wp-bind--hidden="!state.sortAllowed"
									data-wp-bind--disabled="!state.sortAllowed"
								><?php echo esc_html( $loupe_sort_label ); ?></option>
							<?php endforeach; ?>
						</select>
					</label>
				<?php endif; ?>
				<?php if ( $loupe_show_date ) : ?>
					<fieldset class="loupe-search-block__control loupe-search-block__dates" data-wp-bind--hidden="!state.dateAllowed">
						<legend><?php esc_html_e( 'Published', 'loupe-search-block' ); ?></legend>
						<label>
							<span><?php esc_html_e( 'From', 'loupe-search-block' ); ?></span>
							<input type="date" data-wp-bind--value="context.dateFrom" data-wp-bind--max="context.dateTo" data-wp-on--change="actions.setDateFrom" />
						</label>
						<label>
							<span><?php esc_html_e( 'To', 'loupe-search-block' ); ?></span>
							<input type="date" data-wp-bind--value="context.dateTo" data-wp-bind--min="context.dateFrom" data-wp-on--change="actions.setDateTo" />
						</label>
					</fieldset>
				<?php endif; ?>
			</div>
		<?php endif; ?>
	</form>

	<div class="loupe-search-block__status" role="status" aria-live="polite" data-wp-text="state.statusText"></div>

	<div
		id="<?php echo esc_attr( $loupe_uid ); ?>-results"
		class="loupe-search-block__panel"
		hidden
		data-wp-bind--hidden="!context.searched"
		data-wp-class--is-loading="context.loading"
	>
		<div class="loupe-search-block__facets" data-wp-bind--hidden="!state.hasFacets">
			<?php if ( '' !== $loupe_facet_title ) : ?>
				<div class="loupe-search-block__facets-header">
					<h2 class="loupe-search-block__facets-title"><?php echo esc_html( $loupe_facet_title ); ?></h2>
					<button type="button" class="loupe-search-block__reset" hidden data-wp-bind--hidden="!state.hasSelection" data-wp-on--click="actions.clearFacets"><?php esc_html_e( 'Reset', 'loupe-search-block' ); ?></button>
				</div>
			<?php endif; ?>
			<template data-wp-each--group="context.facetGroups" data-wp-each-key="context.group.field">
				<fieldset class="loupe-search-block__facet">
					<legend data-wp-text="context.group.label"></legend>
					<input
						type="search"
						class="loupe-search-block__facet-filter"
						hidden
						data-wp-bind--hidden="!context.group.expanded"
						data-wp-bind--value="state.facetFilterValue"
						data-wp-bind--aria-label="state.facetFilterLabel"
						data-wp-bind--placeholder="state.facetFilterLabel"
						data-wp-on--input="actions.setFacetFilter"
					/>
					<div class="loupe-search-block__facet-options" data-wp-class--is-expanded="context.group.expanded">
					<template data-wp-each--bucket="context.group.buckets" data-wp-each-key="context.bucket.value">
						<label class="loupe-search-block__facet-option" data-wp-bind--data-depth="context.bucket.depth" data-wp-bind--hidden="state.bucketHidden">
							<input
								type="checkbox"
								data-wp-bind--checked="state.bucketChecked"
								data-wp-on--change="actions.toggleFacet"
							/>
							<span class="loupe-search-block__visually-hidden" data-wp-text="context.bucket.parentLabel" data-wp-bind--hidden="!context.bucket.parentLabel"></span>
							<span data-wp-text="context.bucket.label"></span>
							<span class="loupe-search-block__count" data-wp-text="context.bucket.count"></span>
						</label>
					</template>
					</div>
					<p class="loupe-search-block__facet-note" hidden data-wp-bind--hidden="!state.facetTruncatedText" data-wp-text="state.facetTruncatedText"></p>
					<button type="button" class="loupe-search-block__show-all" hidden data-wp-bind--hidden="state.showAllHidden" data-wp-bind--aria-expanded="context.group.expanded" data-wp-on--click="actions.toggleShowAll" data-wp-text="state.showAllText"></button>
				</fieldset>
			</template>
		</div>

		<div class="loupe-search-block__main">
			<ol class="loupe-search-block__results" data-wp-bind--start="state.resultStart" data-wp-style--counter-reset="state.counterReset">
				<template data-wp-each--hit="context.results" data-wp-each-key="context.hit.id">
					<li class="loupe-search-block__result">
						<a class="loupe-search-block__title" data-wp-bind--href="context.hit.url" data-wp-watch="callbacks.renderTitle"></a>
						<span class="loupe-search-block__type" data-wp-text="context.hit.typeLabel"></span>
						<p class="loupe-search-block__excerpt" data-wp-bind--hidden="!context.hit.excerptHtml" data-wp-watch="callbacks.renderExcerpt"></p>
						<dl class="loupe-search-block__meta" data-wp-bind--hidden="!context.hit.meta.length">
							<template data-wp-each--line="context.hit.meta" data-wp-each-key="context.line.key">
								<div class="loupe-search-block__meta-line">
									<dt data-wp-text="context.line.label" data-wp-bind--hidden="!context.line.label"></dt>
									<dd data-wp-text="context.line.value"></dd>
								</div>
							</template>
						</dl>
					</li>
				</template>
			</ol>

			<nav class="loupe-search-block__pagination" aria-label="<?php esc_attr_e( 'Search results pages', 'loupe-search-block' ); ?>" data-wp-bind--hidden="!state.hasPages">
				<button type="button" class="wp-element-button" data-wp-bind--disabled="!state.hasPrev" data-wp-on--click="actions.prevPage"><?php esc_html_e( 'Previous', 'loupe-search-block' ); ?></button>
				<span data-wp-text="state.pageText"></span>
				<button type="button" class="wp-element-button" data-wp-bind--disabled="!state.hasNext" data-wp-on--click="actions.nextPage"><?php esc_html_e( 'Next', 'loupe-search-block' ); ?></button>
			</nav>
		</div>
	</div>
</div>
