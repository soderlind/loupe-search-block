/**
 * Pure helpers for the Loupe Search block. No DOM or store access except
 * `sanitizeHighlight`, which takes the document to use.
 */

export const IDLE_COUNT_MS = 1500;
export const DEBOUNCE_MS = 300;
// How long results wait for the per-field facet counts after the main response.
export const FACET_TIMEOUT_MS = 3000;
export const FACET_SIZE = 10;
// A tree facet needs its parents and children.
export const TREE_FACET_SIZE = 50;
// Values asked for when the visitor shows all values of a facet (Loupe Search 1.9.0's maximum).
export const ALL_FACET_SIZE = 1000;
export const DATE_FIELD = 'post_date';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Whether a value is an existing calendar date in `YYYY-MM-DD` form. Rejects
 * values such as `2026-02-31`, which native date inputs show as empty.
 *
 * @param {*} value Value.
 * @return {boolean} True for a valid date.
 */
export function isValidDate( value ) {
	if ( typeof value !== 'string' || ! DATE_PATTERN.test( value ) ) {
		return false;
	}
	const [ year, month, day ] = value.split( '-' ).map( Number );
	const date = new Date( Date.UTC( year, month - 1, day ) );
	return (
		year >= 1 &&
		date.getUTCFullYear() === year &&
		date.getUTCMonth() === month - 1 &&
		date.getUTCDate() === day
	);
}

const SORTS = {
	newest: [ { by: 'post_date', order: 'desc' } ],
	oldest: [ { by: 'post_date', order: 'asc' } ],
	title_asc: [ { by: 'post_title', order: 'asc' } ],
	title_desc: [ { by: 'post_title', order: 'desc' } ],
};

const HIGHLIGHT_TAGS = { MARK: true, EM: true };

/**
 * Normalise a query the way it is compared for counting: trimmed, lowercased,
 * with whitespace collapsed.
 *
 * @param {string} q Raw query.
 * @return {string} Normalised query.
 */
export function normalizeQuery( q ) {
	return String( q ?? '' )
		.trim()
		.toLowerCase()
		.replace( /\s+/g, ' ' );
}

/**
 * Profile (allowed facets, sorts and date filter) for the selected post type.
 *
 * @param {Object} profiles Profiles keyed by post type and "all".
 * @param {string} postType Selected post type.
 * @return {{facets: string[], sorts: string[], date: boolean}} Profile.
 */
export function profileFor( profiles, postType ) {
	return (
		( profiles && ( profiles[ postType ] || profiles.all ) ) || {
			facets: [],
			sorts: [ 'relevance' ],
			date: false,
		}
	);
}

/**
 * Filter predicates for the date range. Dates are `YYYY-MM-DD`; the end date
 * includes the whole day. Invalid dates are ignored.
 *
 * @param {string} from Start date.
 * @param {string} to   End date.
 * @return {Array} Predicates.
 */
export function dateRangeItems( from, to ) {
	const items = [];
	if ( isValidDate( from ) ) {
		items.push( {
			type: 'pred',
			field: DATE_FIELD,
			op: 'gte',
			value: from,
		} );
	}
	if ( isValidDate( to ) ) {
		items.push( {
			type: 'pred',
			field: DATE_FIELD,
			op: 'lte',
			value: to + ' 23:59:59',
		} );
	}
	return items;
}

/**
 * Build the POST /search payload.
 *
 * @param {Object}  ctx                Block context.
 * @param {Object}  [opts]             Options.
 * @param {boolean} [opts.countSearch] Ask Loupe Search to count the search.
 * @param {number}  [opts.size]        Page size override.
 * @return {Object} Payload.
 */
export function buildPayload( ctx, opts = {} ) {
	const profile = profileFor( ctx.profiles, ctx.postType );
	const payload = {
		q: cleanUrlQuery( ctx.q ),
		postTypes:
			ctx.postType && ctx.postType !== 'all' ? [ ctx.postType ] : 'all',
		page: {
			number: opts.size ? 1 : ctx.page || 1,
			size: opts.size || ctx.perPage || 10,
		},
	};

	if ( SORTS[ ctx.sort ] && profile.sorts.includes( ctx.sort ) ) {
		payload.sort = SORTS[ ctx.sort ];
	}

	const items = [];
	profile.facets.forEach( ( field ) => {
		const values = selectedValues( ctx.selected, field );
		if ( values.length ) {
			items.push( {
				type: 'pred',
				field,
				op: 'in',
				value: [ ...values ],
			} );
		}
	} );
	if ( ctx.showDate && profile.date ) {
		items.push( ...dateRangeItems( ctx.dateFrom, ctx.dateTo ) );
	}
	if ( items.length ) {
		payload.filter = { type: 'and', items };
	}
	if ( profile.facets.length && ! opts.size ) {
		payload.facets = profile.facets.map( ( field ) => ( {
			type: 'terms',
			field,
			size: facetSize( ctx.facetTrees, field, ctx.expanded ),
			minCount: 1,
		} ) );
	}

	if ( ! opts.size ) {
		if ( ctx.highlight ) {
			payload.attributesToHighlight = ctx.showExcerpt
				? [ 'post_title', 'post_content' ]
				: [ 'post_title' ];
			payload.highlightStartTag = '<mark>';
			payload.highlightEndTag = '</mark>';
		}
		if ( ctx.highlight && ctx.showExcerpt ) {
			payload.attributesToCrop = [ 'post_content' ];
			payload.cropLength = 30;
		}
	}

	if ( opts.countSearch ) {
		payload.countSearch = true;
	}

	return payload;
}

/**
 * Payloads that count each facet field with a selection as if its own
 * selection were empty, so the field's other values stay visible and can be
 * combined (OR). Other filters still apply.
 *
 * @param {Object} ctx Block context.
 * @return {Array<{field: string, payload: Object}>} One payload per field with a selection.
 */
export function disjunctiveFacetPayloads( ctx ) {
	const profile = profileFor( ctx.profiles, ctx.postType );
	return profile.facets
		.filter( ( field ) => selectedValues( ctx.selected, field ).length )
		.map( ( field ) => {
			const payload = buildPayload(
				{ ...ctx, selected: { ...ctx.selected, [ field ]: [] } },
				{ size: 1 }
			);
			delete payload.sort;
			payload.facets = [
				{
					type: 'terms',
					field,
					size: facetSize( ctx.facetTrees, field, ctx.expanded ),
					minCount: 1,
				},
			];
			return { field, payload };
		} );
}

/**
 * Replace facet distributions with the disjunctive ones.
 *
 * A selected value can fall outside an override's top buckets; it then keeps
 * its bucket from the main response so its count is not shown as zero.
 * `loaded` keeps the number of buckets the override returned.
 *
 * @param {Object} facets    Facets from the main response.
 * @param {Array}  overrides [field, facet] pairs; facet is undefined when its request failed.
 * @param {Object} selected  Field selections.
 * @return {Object} Merged facets.
 */
export function mergeFacetOverrides( facets, overrides, selected ) {
	const merged = { ...( facets || {} ) };
	overrides.forEach( ( [ field, facet ] ) => {
		if ( ! facet ) {
			return;
		}
		const buckets = [ ...( facet.buckets || [] ) ];
		const seen = new Set( buckets.map( ( b ) => String( b.value ) ) );
		const main = merged[ field ]?.buckets || [];
		selectedValues( selected, field ).forEach( ( value ) => {
			const bucket = main.find( ( b ) => String( b.value ) === value );
			if ( bucket && ! seen.has( value ) ) {
				buckets.push( bucket );
			}
		} );
		merged[ field ] = {
			...facet,
			buckets,
			loaded: ( facet.buckets || [] ).length,
		};
	} );
	return merged;
}

/**
 * Separator of a tree facet field, or '' when the field is a flat list.
 *
 * @param {Object} trees Field => path separator.
 * @param {string} field Facet field.
 * @return {string} Separator.
 */
export function treeSeparator( trees, field ) {
	return trees && Object.hasOwn( trees, field ) && trees[ field ]
		? String( trees[ field ] )
		: '';
}

/**
 * Number of buckets to ask for.
 *
 * @param {Object} trees    Field => path separator.
 * @param {string} field    Facet field.
 * @param {Object} expanded Field => true when all its values are shown.
 * @return {number} Facet size.
 */
export function facetSize( trees, field, expanded ) {
	if ( expanded && Object.hasOwn( expanded, field ) && expanded[ field ] ) {
		return ALL_FACET_SIZE;
	}
	return treeSeparator( trees, field ) ? TREE_FACET_SIZE : FACET_SIZE;
}

/**
 * Order the buckets of a tree facet so children follow their parent, and label
 * each with its last path segment. Values are full paths ("A › B"); a bucket
 * whose parent is missing becomes a root and keeps its full path as label.
 * Siblings are sorted by count, then label.
 *
 * @param {Array}  buckets   Buckets with value, label and count.
 * @param {string} separator Path separator.
 * @return {Array} Buckets with depth, in tree order.
 */
export function treeBuckets( buckets, separator ) {
	const byValue = new Map( buckets.map( ( b ) => [ b.value, b ] ) );
	const children = new Map();
	const roots = [];
	buckets.forEach( ( b ) => {
		const cut = b.value.lastIndexOf( separator );
		const parent = cut > 0 ? b.value.slice( 0, cut ) : '';
		if ( parent && byValue.has( parent ) ) {
			if ( ! children.has( parent ) ) {
				children.set( parent, [] );
			}
			children.get( parent ).push( b );
		} else {
			roots.push( b );
		}
	} );
	const order = ( list ) =>
		[ ...list ].sort(
			( a, b ) => b.count - a.count || a.label.localeCompare( b.label )
		);
	const out = [];
	const walk = ( list, depth ) =>
		order( list ).forEach( ( b ) => {
			const cut = b.label.lastIndexOf( separator );
			const short = depth > 0 && cut >= 0;
			out.push( {
				...b,
				depth,
				label: short
					? b.label.slice( cut + separator.length )
					: b.label,
				// Read before the short label, so same-named children stay distinct.
				parentLabel: short
					? b.label.slice( 0, cut + separator.length )
					: '',
			} );
			walk( children.get( b.value ) || [], depth + 1 );
		} );
	walk( roots, 0 );
	return out;
}

/**
 * Read a field's own array of selected values, never an inherited property.
 *
 * @param {Object} selected Field selections.
 * @param {string} field    Facet field.
 * @return {Array} Selected values.
 */
export function selectedValues( selected, field ) {
	return selected &&
		Object.hasOwn( selected, field ) &&
		Array.isArray( selected[ field ] )
		? selected[ field ]
		: [];
}

/**
 * Keep only the selections that are still valid for the profile.
 *
 * @param {Object}   selected Field => values.
 * @param {string[]} facets   Allowed facet fields.
 * @return {Object} Pruned selection.
 */
export function pruneSelected( selected, facets ) {
	const out = {};
	( facets || [] ).forEach( ( field ) => {
		const values = selectedValues( selected, field );
		if ( values.length ) {
			Object.defineProperty( out, field, {
				value: [ ...values ],
				enumerable: true,
				writable: true,
				configurable: true,
			} );
		}
	} );
	return out;
}

/**
 * Turn the facet distribution into display groups. Selected values stay
 * visible even when the current results no longer contain them.
 *
 * @param {string[]} fields        Facet fields in display order.
 * @param {Object}   facets        Response facets.
 * @param {Object}   selected      Field => selected values.
 * @param {Object}   labels        Field => group label.
 * @param {Object}   [valueLabels] Field => value => label (e.g. author ID => name).
 * @param {Object}   [trees]       Field => path separator for tree facets.
 * @param {Object}   [expanded]    Field => true when all its values are shown.
 * @return {Array} Groups. `total` is the field's number of values (0 when
 *                 Loupe Search does not report it), `shown` how many of them
 *                 were returned and `more` whether some were left out.
 */
export function buildFacetGroups(
	fields,
	facets,
	selected,
	labels,
	valueLabels,
	trees,
	expanded
) {
	const groups = [];
	( fields || [] ).forEach( ( field ) => {
		const names = ( valueLabels && valueLabels[ field ] ) || {};
		const bucket = ( value, count ) => ( {
			value,
			label: Object.hasOwn( names, value )
				? String( names[ value ] )
				: value,
			count,
			depth: 0,
			parentLabel: '',
		} );
		const facet = ( facets && facets[ field ] ) || {};
		let buckets = ( facet.buckets || [] ).map( ( b ) =>
			bucket( String( b.value ), Number( b.count ) || 0 )
		);
		const total = Number( facet.total ) || 0;
		// Buckets Loupe Search returned, not selected values added afterwards.
		const shown = Number.isInteger( facet.loaded )
			? facet.loaded
			: buckets.length;
		const more = total > shown;
		const seen = new Set( buckets.map( ( b ) => b.value ) );
		selectedValues( selected, field ).forEach( ( value ) => {
			if ( ! seen.has( value ) ) {
				buckets.push( bucket( value, 0 ) );
			}
		} );
		const separator = treeSeparator( trees, field );
		if ( separator ) {
			buckets = treeBuckets( buckets, separator );
		}
		if ( buckets.length ) {
			groups.push( {
				field,
				label:
					labels && Object.hasOwn( labels, field )
						? labels[ field ]
						: field,
				buckets,
				total,
				shown,
				more,
				expanded: Boolean(
					expanded &&
					Object.hasOwn( expanded, field ) &&
					expanded[ field ]
				),
			} );
		}
	} );
	return groups;
}

/**
 * Whether a facet bucket matches the filter typed above a facet's values.
 *
 * @param {Object} bucket Bucket with value and label.
 * @param {string} filter Filter text.
 * @return {boolean} True when it matches or the filter is empty.
 */
export function bucketMatches( bucket, filter ) {
	const needle = String( filter ?? '' )
		.trim()
		.toLocaleLowerCase();
	if ( ! needle ) {
		return true;
	}
	return `${ bucket.label }\n${ bucket.value }`
		.toLocaleLowerCase()
		.includes( needle );
}

/**
 * Escape text for use as HTML.
 *
 * @param {string} text Text.
 * @return {string} Escaped HTML.
 */
export function escapeHtml( text ) {
	return String( text ?? '' )
		.replace( /&/g, '&amp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' )
		.replace( /"/g, '&quot;' )
		.replace( /'/g, '&#039;' );
}

/**
 * Decode HTML entities (e.g. `&#8217;`) into plain text.
 *
 * @param {string}   text Text that may contain entities.
 * @param {Document} doc  Document used to decode.
 * @return {string} Plain text.
 */
export function decodeEntities( text, doc ) {
	const el = doc.createElement( 'textarea' );
	el.innerHTML = String( text ?? '' );
	return el.value;
}

/**
 * Keep only <mark> and <em> (without attributes) from highlighted HTML.
 *
 * @param {string}   html HTML from the search engine.
 * @param {Document} doc  Document used to parse.
 * @return {string} Safe HTML.
 */
export function sanitizeHighlight( html, doc ) {
	const tpl = doc.createElement( 'template' );
	tpl.innerHTML = String( html ?? '' );
	const walk = ( parent ) => {
		Array.from( parent.childNodes ).forEach( ( child ) => {
			if ( child.nodeType === 1 ) {
				if ( ! HIGHLIGHT_TAGS[ child.tagName ] ) {
					child.replaceWith(
						doc.createTextNode( child.textContent )
					);
				} else {
					Array.from( child.attributes ).forEach( ( a ) =>
						child.removeAttribute( a.name )
					);
					walk( child );
				}
			} else if ( child.nodeType !== 3 ) {
				child.remove();
			}
		} );
	};
	walk( tpl.content );
	return tpl.innerHTML;
}

/**
 * Map a search hit to what the result template shows. Both HTML fields are safe
 * to assign to innerHTML.
 *
 * @param {Object}   hit              Hit from the REST response.
 * @param {Object}   opts             Options.
 * @param {boolean}  opts.highlight   Use highlighted fields.
 * @param {boolean}  opts.showExcerpt Show an excerpt.
 * @param {string}   opts.untitled    Fallback title.
 * @param {Document} doc              Document used to sanitise.
 * @return {Object} Result.
 */
export function toResult( hit, opts, doc ) {
	const formatted = ( opts.highlight && hit._formatted ) || {};
	const title = decodeEntities( hit.title || '', doc ).trim();

	let titleHtml;
	if ( formatted.post_title ) {
		titleHtml = sanitizeHighlight( formatted.post_title, doc );
	} else {
		titleHtml = escapeHtml( title || opts.untitled || '' );
	}

	// Loupe only crops content around matches. When the hit matched elsewhere
	// (e.g. the title), it returns the whole post, so use the short excerpt.
	let excerptHtml = '';
	if ( opts.showExcerpt ) {
		const content = formatted.post_content || '';
		excerptHtml = content.includes( '<mark>' )
			? sanitizeHighlight( content, doc )
			: escapeHtml( decodeEntities( hit.excerpt || '', doc ) );
	}

	return {
		id: String( hit.post_type || '' ) + ':' + String( hit.id ),
		url: String( hit.url || '' ),
		typeLabel: String( hit.post_type_label || '' ),
		titleHtml,
		excerptHtml,
		meta: hitMeta( hit.meta ),
	};
}

/**
 * Label/value lines added to a hit with the `loupe_search_block_hit_meta`
 * filter. Shown as text; lines without a value are dropped.
 *
 * @param {*} meta Meta from the REST response.
 * @return {Array<{key: string, label: string, value: string}>} Lines.
 */
export function hitMeta( meta ) {
	if ( ! Array.isArray( meta ) ) {
		return [];
	}
	return meta
		.filter( ( line ) => line && typeof line === 'object' )
		.map( ( line, i ) => ( {
			key: String( i ),
			label: String( line.label ?? '' ).trim(),
			value: String( line.value ?? '' ).trim(),
		} ) )
		.filter( ( line ) => line.value !== '' );
}

/**
 * URL parameter names for the search state. Prefixed with "l" so they never
 * collide with WordPress public query vars (s, p, page, paged, order …).
 */
export const URL_PARAMS = {
	q: 'lq',
	page: 'lpage',
	postType: 'ltype',
	sort: 'lsort',
	dateFrom: 'lfrom',
	dateTo: 'lto',
};
// One repeated `lf_<field>=<value>` parameter per selected facet value.
export const URL_FACET_PREFIX = 'lf_';
export const URL_MAX_QUERY = 256;
const URL_MAX_VALUES = 50;
const URL_MAX_PAGE = 10000;

/**
 * Clean a query: no control characters, trimmed and capped. Searches, URL
 * writes and URL reads all use it, so a shared link repeats the same search.
 *
 * @param {*} value Raw value.
 * @return {string} Query.
 */
export function cleanUrlQuery( value ) {
	return Array.from(
		String( value ?? '' )
			.replace( /[\u0000-\u001f\u007f]/g, ' ' )
			.trim()
	)
		.slice( 0, URL_MAX_QUERY )
		.join( '' )
		.trim();
}

/**
 * Whether a URL parameter belongs to the block.
 *
 * @param {string} key Parameter name.
 * @return {boolean} True for the block's own parameters.
 */
function isUrlStateKey( key ) {
	return (
		Object.values( URL_PARAMS ).includes( key ) ||
		key.startsWith( URL_FACET_PREFIX )
	);
}

/**
 * Write the search state into URL parameters. The block's own parameters are
 * replaced; other parameters are kept in order. Defaults are left out, and an
 * empty query removes every block parameter.
 *
 * @param {URLSearchParams} params Current parameters.
 * @param {Object}          ctx    Block context.
 * @return {URLSearchParams} New parameters.
 */
export function writeUrlState( params, ctx ) {
	const out = new URLSearchParams();
	for ( const [ key, value ] of params ) {
		if ( ! isUrlStateKey( key ) ) {
			out.append( key, value );
		}
	}
	const q = cleanUrlQuery( ctx.q );
	if ( ! q ) {
		return out;
	}
	const profile = profileFor( ctx.profiles, ctx.postType );
	out.set( URL_PARAMS.q, q );
	if ( ctx.postType && ctx.postType !== 'all' ) {
		out.set( URL_PARAMS.postType, ctx.postType );
	}
	if (
		ctx.sort &&
		ctx.sort !== ( ctx.defaultSort || 'relevance' ) &&
		profile.sorts.includes( ctx.sort )
	) {
		out.set( URL_PARAMS.sort, ctx.sort );
	}
	if ( ctx.showDate && profile.date ) {
		if ( isValidDate( ctx.dateFrom ) ) {
			out.set( URL_PARAMS.dateFrom, ctx.dateFrom );
		}
		if ( isValidDate( ctx.dateTo ) ) {
			out.set( URL_PARAMS.dateTo, ctx.dateTo );
		}
	}
	profile.facets.forEach( ( field ) => {
		selectedValues( ctx.selected, field ).forEach( ( value ) =>
			out.append( URL_FACET_PREFIX + field, value )
		);
	} );
	if ( ctx.page > 1 ) {
		out.set( URL_PARAMS.page, String( ctx.page ) );
	}
	return out;
}

/**
 * Read the search state from URL parameters. Values the block cannot use are
 * ignored: unknown post types, sorts or facet fields, hidden controls, bad
 * dates and pages below 1. A page beyond the last one is clamped after the
 * results load.
 *
 * @param {URLSearchParams} params URL parameters.
 * @param {Object}          ctx    Block context (profiles, defaults and shown controls).
 * @return {Object} State: q, postType, sort, dateFrom, dateTo, page and selected.
 */
export function readUrlState( params, ctx ) {
	const profiles = ctx.profiles || {};
	const defaultSort = ctx.defaultSort || 'relevance';
	const state = {
		q: cleanUrlQuery( params.get( URL_PARAMS.q ) ),
		postType: 'all',
		sort: defaultSort,
		dateFrom: '',
		dateTo: '',
		page: 1,
		selected: {},
	};

	const type = params.get( URL_PARAMS.postType );
	if (
		ctx.showTypes &&
		type &&
		type !== 'all' &&
		Object.hasOwn( profiles, type )
	) {
		state.postType = type;
	}
	const profile = profileFor( profiles, state.postType );
	if ( ! profile.sorts.includes( state.sort ) ) {
		state.sort = 'relevance';
	}

	const sort = params.get( URL_PARAMS.sort );
	if ( ctx.showSort && sort && profile.sorts.includes( sort ) ) {
		state.sort = sort;
	}

	if ( ctx.showDate && profile.date ) {
		const from = params.get( URL_PARAMS.dateFrom ) || '';
		const to = params.get( URL_PARAMS.dateTo ) || '';
		state.dateFrom = isValidDate( from ) ? from : '';
		state.dateTo = isValidDate( to ) ? to : '';
	}

	const page = params.get( URL_PARAMS.page ) || '';
	if ( /^\d+$/.test( page ) && Number( page ) >= 1 ) {
		state.page = Math.min( Number( page ), URL_MAX_PAGE );
	}

	const raw = {};
	profile.facets.forEach( ( field ) => {
		const values = [
			...new Set(
				params
					.getAll( URL_FACET_PREFIX + field )
					.filter( ( value ) => value !== '' )
			),
		].slice( 0, URL_MAX_VALUES );
		Object.defineProperty( raw, field, {
			value: values,
			enumerable: true,
		} );
	} );
	state.selected = pruneSelected( raw, profile.facets );

	return state;
}

/**
 * Value for the results list's `counter-reset`, so list-item counters follow
 * `ol[start]` even when the browser keeps the old numbers after `start` changes.
 *
 * @param {number} start Number of the first result.
 * @return {string} CSS value.
 */
export function counterReset( start ) {
	const n = Math.max( 1, Math.floor( Number( start ) || 1 ) );
	return 'list-item ' + ( n - 1 );
}

/**
 * Minimal printf for translated strings (%d, %s, %1$d …).
 *
 * @param {string} str  Format.
 * @param {Array}  args Arguments.
 * @return {string} Formatted string.
 */
export function format( str, ...args ) {
	let i = 0;
	return String( str ).replace( /%(?:(\d+)\$)?([sd])/g, ( _m, pos ) => {
		const idx = pos ? parseInt( pos, 10 ) - 1 : i++;
		return String( args[ idx ] );
	} );
}

/**
 * Toggle one custom field in the block's `customFields` selection.
 *
 * An undefined selection means every eligible field is shown, so the first
 * change turns it into an explicit list. Saved fields that are no longer
 * eligible are kept, so they come back if the field is made filterable again.
 *
 * @param {string[]|undefined} selection Saved selection.
 * @param {string[]}           eligible  Fields the block can offer now.
 * @param {string}             field     Field to toggle.
 * @param {boolean}            checked   Whether the field should be shown.
 * @return {string[]} New selection.
 */
export function toggleCustomField( selection, eligible, field, checked ) {
	const current = Array.isArray( selection ) ? selection : eligible;
	const rest = current.filter( ( f ) => f !== field );
	return checked ? [ ...rest, field ] : rest;
}

/**
 * Resolve the controls to show in the non-interactive editor preview.
 *
 * @param {Object} attributes Block attributes.
 * @param {Object} config     Editor configuration from PHP.
 * @return {Object} Preview controls derived from the block settings.
 */
export function buildEditorPreview( attributes, config ) {
	const profiles = config.profiles || {};
	const postTypes = config.postTypes || [];
	const allSorts = profiles.all?.sorts || [ 'relevance' ];
	const customFields = attributes.customFields;
	const facets = ( profiles.all?.facets || [] ).filter( ( field ) => {
		if ( field.startsWith( 'taxonomy_' ) ) {
			return attributes.showFacets;
		}
		if ( field === 'post_author' ) {
			return attributes.showAuthorFilter;
		}
		return (
			attributes.showCustomFields &&
			( ! Array.isArray( customFields ) ||
				customFields.includes( field ) )
		);
	} );

	return {
		postTypes:
			attributes.showTypeFilter && postTypes.length > 1 ? postTypes : [],
		sorts: attributes.showSort && allSorts.length > 1 ? allSorts : [],
		defaultSort: allSorts.includes( attributes.defaultSort )
			? attributes.defaultSort
			: 'relevance',
		showDate:
			attributes.showDateFilter &&
			Object.values( profiles ).some( ( profile ) => profile.date ),
		facets: facets.map( ( field ) => ( {
			field,
			label:
				config.facetLabels?.[ field ] ||
				config.customFields?.find(
					( option ) => option.field === field
				)?.label ||
				field,
		} ) ),
	};
}
