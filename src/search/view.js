/**
 * Loupe Search block: live search with the Interactivity API.
 */
import {
	store,
	getContext,
	getElement,
	withScope,
	withSyncEvent,
} from '@wordpress/interactivity';

import {
	DEBOUNCE_MS,
	FACET_TIMEOUT_MS,
	IDLE_COUNT_MS,
	buildFacetGroups,
	buildPayload,
	bucketMatches,
	counterReset,
	disjunctiveFacetPayloads,
	mergeFacetOverrides,
	normalizeQuery,
	profileFor,
	pruneSelected,
	readUrlState,
	selectedValues,
	format,
	toResult,
	writeUrlState,
} from './lib';

// Timers per block instance, keyed by the block's uid.
const timers = new Map();

function clearTimers( uid ) {
	const t = timers.get( uid );
	if ( t ) {
		clearTimeout( t.debounce );
		clearTimeout( t.idle );
	}
	timers.delete( uid );
}

function reset( ctx ) {
	ctx.requestId++;
	ctx.results = [];
	ctx.facetGroups = [];
	ctx.total = 0;
	ctx.totalPages = 0;
	ctx.page = 1;
	ctx.loading = false;
	ctx.error = false;
	ctx.searched = false;
	syncUrl( ctx );
}

/**
 * Mirror the search state in the page URL. Uses replaceState, so searching
 * adds no history entries; Back returns to the URL of the last search.
 *
 * @param {Object} ctx Block context.
 */
function syncUrl( ctx ) {
	if ( ! ctx.syncUrl ) {
		return;
	}
	try {
		const url = new URL( window.location.href );
		const params = writeUrlState( url.searchParams, ctx ).toString();
		const next = url.pathname + ( params ? '?' + params : '' ) + url.hash;
		const current =
			window.location.pathname +
			window.location.search +
			window.location.hash;
		if ( next !== current ) {
			window.history.replaceState( window.history.state, '', next );
		}
	} catch {
		// The URL is a convenience; never let it break the search.
	}
}

function request( payload, signal ) {
	const headers = { 'Content-Type': 'application/json' };
	if ( state.nonce ) {
		headers[ 'X-WP-Nonce' ] = state.nonce;
	}
	return fetch( state.restUrl, {
		method: 'POST',
		credentials: 'same-origin',
		headers,
		body: JSON.stringify( payload ),
		signal,
	} );
}

const { state, actions } = store( 'loupe-search/search', {
	state: {
		get statusText() {
			const ctx = getContext();
			if ( ctx.loading ) {
				return state.i18n.loading;
			}
			if ( ! ctx.searched ) {
				return '';
			}
			if ( ctx.error ) {
				return state.i18n.error;
			}
			if ( ! ctx.total ) {
				return state.i18n.noResults;
			}
			return format(
				ctx.total === 1
					? state.i18n.resultsOne
					: state.i18n.resultsMany,
				ctx.total
			);
		},
		get hasFacets() {
			return getContext().facetGroups.length > 0;
		},
		get hasPages() {
			return getContext().totalPages > 1;
		},
		get resultStart() {
			const ctx = getContext();
			return ( Math.max( 1, ctx.page ) - 1 ) * ctx.perPage + 1;
		},
		get counterReset() {
			return counterReset( state.resultStart );
		},
		get hasSelection() {
			const ctx = getContext();
			return Object.keys( ctx.selected ).some(
				( field ) => selectedValues( ctx.selected, field ).length > 0
			);
		},
		get hasPrev() {
			return getContext().page > 1;
		},
		get hasNext() {
			const ctx = getContext();
			return ctx.page < ctx.totalPages;
		},
		get pageText() {
			const ctx = getContext();
			return format( state.i18n.page, ctx.page, ctx.totalPages );
		},
		get sortAllowed() {
			const ctx = getContext();
			return profileFor( ctx.profiles, ctx.postType ).sorts.includes(
				ctx.option
			);
		},
		get dateAllowed() {
			const ctx = getContext();
			return profileFor( ctx.profiles, ctx.postType ).date;
		},
		get bucketHidden() {
			const ctx = getContext();
			return (
				ctx.group.expanded &&
				! bucketMatches(
					ctx.bucket,
					ctx.facetFilter[ ctx.group.field ]
				)
			);
		},
		get showAllHidden() {
			const { group } = getContext();
			return ! group.more && ! group.expanded;
		},
		get showAllText() {
			const { group } = getContext();
			return group.expanded
				? state.i18n.showFewer
				: format( state.i18n.showAll, group.total );
		},
		get facetFilterValue() {
			const ctx = getContext();
			return ctx.facetFilter[ ctx.group.field ] || '';
		},
		get facetFilterLabel() {
			return format( state.i18n.filterFacet, getContext().group.label );
		},
		get facetTruncatedText() {
			const { group } = getContext();
			return group.expanded && group.more
				? format( state.i18n.facetTruncated, group.shown, group.total )
				: '';
		},
		get bucketChecked() {
			const ctx = getContext();
			const values = selectedValues( ctx.selected, ctx.group.field );
			return values.includes( ctx.bucket.value );
		},
	},

	actions: {
		input( event ) {
			const ctx = getContext();
			ctx.q = event.target.value;
			clearTimers( ctx.uid );

			if ( ! ctx.q.trim() ) {
				reset( ctx );
				return;
			}

			ctx.page = 1;
			timers.set( ctx.uid, {
				debounce: setTimeout(
					withScope( () => actions.search( false ) ),
					DEBOUNCE_MS
				),
				idle: setTimeout(
					withScope( () => actions.count() ),
					IDLE_COUNT_MS
				),
			} );
		},

		submit: withSyncEvent( ( event ) => {
			event.preventDefault();
			const ctx = getContext();
			clearTimers( ctx.uid );
			if ( ! ctx.q.trim() ) {
				reset( ctx );
				return;
			}
			ctx.page = 1;
			actions.search( true );
		} ),

		setPostType( event ) {
			const ctx = getContext();
			ctx.postType = event.target.value;
			const profile = profileFor( ctx.profiles, ctx.postType );
			ctx.selected = pruneSelected( ctx.selected, profile.facets );
			if ( ! profile.sorts.includes( ctx.sort ) ) {
				ctx.sort = 'relevance';
			}
			ctx.page = 1;
			actions.search( false );
		},

		setSort( event ) {
			const ctx = getContext();
			ctx.sort = event.target.value;
			ctx.page = 1;
			actions.search( false );
		},

		setDateFrom( event ) {
			const ctx = getContext();
			ctx.dateFrom = event.target.value;
			ctx.page = 1;
			actions.search( false );
		},

		setDateTo( event ) {
			const ctx = getContext();
			ctx.dateTo = event.target.value;
			ctx.page = 1;
			actions.search( false );
		},

		toggleFacet( event ) {
			const ctx = getContext();
			const field = ctx.group.field;
			const value = ctx.bucket.value;
			const current = selectedValues( ctx.selected, field ).filter(
				( v ) => v !== value
			);
			if ( event.target.checked ) {
				current.push( value );
			}
			ctx.selected = { ...ctx.selected, [ field ]: current };
			ctx.page = 1;
			actions.search( false );
		},

		toggleShowAll() {
			const ctx = getContext();
			const field = ctx.group.field;
			ctx.expanded = { ...ctx.expanded, [ field ]: ! ctx.group.expanded };
			ctx.facetFilter = { ...ctx.facetFilter, [ field ]: '' };
			actions.search( false );
		},

		setFacetFilter( event ) {
			const ctx = getContext();
			ctx.facetFilter = {
				...ctx.facetFilter,
				[ ctx.group.field ]: event.target.value,
			};
		},

		clearFacets() {
			const ctx = getContext();
			ctx.selected = {};
			ctx.page = 1;
			actions.search( false );
		},

		prevPage() {
			const ctx = getContext();
			if ( ctx.page > 1 ) {
				ctx.page--;
				actions.search( false );
			}
		},

		nextPage() {
			const ctx = getContext();
			if ( ctx.page < ctx.totalPages ) {
				ctx.page++;
				actions.search( false );
			}
		},

		/**
		 * Run the search and show the results.
		 *
		 * @param {boolean} settled The visitor finished typing (Enter), so count the query once.
		 */
		*search( settled ) {
			const ctx = getContext();
			if ( ! ctx.q.trim() ) {
				reset( ctx );
				return;
			}

			const id = ++ctx.requestId;
			const normalized = normalizeQuery( ctx.q );
			const countSearch = settled && normalized !== ctx.lastCounted;
			if ( countSearch ) {
				ctx.lastCounted = normalized;
			}

			ctx.loading = true;
			ctx.error = false;

			// Facet counts that ignore their own field's selection; best effort,
			// aborted if they lag the main response by more than FACET_TIMEOUT_MS.
			const facetAbort = new AbortController();
			let facetTimer;
			let clampTo = 0;
			try {
				const facetRequests = disjunctiveFacetPayloads( ctx ).map(
					( { field, payload } ) =>
						request( payload, facetAbort.signal )
							.then( ( r ) => ( r.ok ? r.json() : null ) )
							.then( ( d ) => [ field, d?.facets?.[ field ] ] )
							.catch( () => [ field, undefined ] )
				);
				const response = yield request(
					buildPayload( ctx, { countSearch } )
				);
				if ( ! response.ok ) {
					if ( response.status === 400 && ctx.page > 1 ) {
						// E.g. a restored page deeper than Loupe Search allows.
						clampTo = 1;
						return;
					}
					throw new Error( String( response.status ) );
				}
				const data = yield response.json();
				facetTimer = setTimeout(
					() => facetAbort.abort(),
					FACET_TIMEOUT_MS
				);
				const overrides = yield Promise.all( facetRequests );
				const facets = mergeFacetOverrides(
					data.facets,
					overrides,
					ctx.selected
				);
				if ( id !== ctx.requestId ) {
					return;
				}

				const totalPages = Number( data.pagination?.total_pages ) || 0;
				if ( totalPages > 0 && ctx.page > totalPages ) {
					// A restored or stale page beyond the last one.
					clampTo = totalPages;
					return;
				}

				const opts = {
					highlight: ctx.highlight,
					showExcerpt: ctx.showExcerpt,
					untitled: state.i18n.untitled,
				};
				ctx.results = ( data.hits || [] ).map( ( hit ) =>
					toResult( hit, opts, document )
				);
				ctx.total = Number( data.pagination?.total ) || 0;
				ctx.totalPages = totalPages;
				ctx.facetGroups = buildFacetGroups(
					profileFor( ctx.profiles, ctx.postType ).facets,
					facets,
					ctx.selected,
					ctx.facetLabels,
					ctx.valueLabels,
					ctx.facetTrees,
					ctx.expanded
				);
			} catch {
				if ( id === ctx.requestId ) {
					ctx.error = true;
					ctx.results = [];
					ctx.total = 0;
					ctx.totalPages = 0;
				}
			} finally {
				clearTimeout( facetTimer );
				facetAbort.abort();
				if ( id === ctx.requestId ) {
					if ( clampTo ) {
						ctx.page = clampTo;
						actions.search( false );
					} else {
						ctx.loading = false;
						ctx.searched = true;
						syncUrl( ctx );
					}
				}
			}
		},

		/**
		 * Count the settled query in Search insights without changing the results.
		 */
		*count() {
			const ctx = getContext();
			const normalized = normalizeQuery( ctx.q );
			if ( ! normalized || normalized === ctx.lastCounted ) {
				return;
			}
			ctx.lastCounted = normalized;
			try {
				yield request(
					buildPayload( ctx, { countSearch: true, size: 1 } )
				);
			} catch {
				// Counting is best effort.
			}
		},
	},

	callbacks: {
		init() {
			const ctx = getContext();
			ctx.ready = true;
			if ( ! ctx.syncUrl ) {
				return;
			}
			const restored = readUrlState(
				new URLSearchParams( window.location.search ),
				ctx
			);
			if ( ! restored.q ) {
				return;
			}
			Object.assign( ctx, restored );
			actions.search( false );
		},
		renderTitle() {
			const { ref } = getElement();
			ref.innerHTML = getContext().hit.titleHtml;
		},
		renderExcerpt() {
			const { ref } = getElement();
			ref.innerHTML = getContext().hit.excerptHtml;
		},
	},
} );
