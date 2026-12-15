import {
	ALL_FACET_SIZE,
	bucketMatches,
	buildFacetGroups,
	buildEditorPreview,
	buildPayload,
	cleanUrlQuery,
	counterReset,
	dateRangeItems,
	decodeEntities,
	disjunctiveFacetPayloads,
	facetSize,
	format,
	mergeFacetOverrides,
	normalizeQuery,
	profileFor,
	pruneSelected,
	readUrlState,
	selectedValues,
	sanitizeHighlight,
	toResult,
	toggleCustomField,
	writeUrlState,
} from '../../src/search/lib';

const profiles = {
	all: { facets: [], sorts: [ 'relevance', 'newest', 'oldest' ], date: true },
	post: {
		facets: [ 'taxonomy_category', 'taxonomy_post_tag', 'post_author' ],
		sorts: [ 'relevance', 'newest', 'oldest', 'title_asc', 'title_desc' ],
		date: true,
	},
	page: { facets: [], sorts: [ 'relevance' ], date: false },
};

const baseCtx = {
	q: ' Hello ',
	postType: 'all',
	sort: 'relevance',
	page: 2,
	perPage: 5,
	profiles,
	selected: {},
	showDate: false,
	dateFrom: '',
	dateTo: '',
	highlight: true,
	showExcerpt: true,
};

describe( 'normalizeQuery', () => {
	it( 'trims, lowercases and collapses whitespace', () => {
		expect( normalizeQuery( '  Hello   World ' ) ).toBe( 'hello world' );
		expect( normalizeQuery( undefined ) ).toBe( '' );
	} );
} );

describe( 'profileFor', () => {
	it( 'falls back to "all" and then to relevance only', () => {
		expect( profileFor( profiles, 'movie' ) ).toBe( profiles.all );
		expect( profileFor( undefined, 'post' ) ).toEqual( {
			facets: [],
			sorts: [ 'relevance' ],
			date: false,
		} );
	} );
} );

describe( 'buildEditorPreview', () => {
	it( 'shows controls and facets enabled by the block settings', () => {
		expect(
			buildEditorPreview(
				{
					showTypeFilter: true,
					showFacets: true,
					showAuthorFilter: true,
					showCustomFields: true,
					customFields: [ 'price' ],
					showDateFilter: true,
					showSort: true,
					defaultSort: 'newest',
				},
				{
					profiles: {
						all: {
							facets: [
								'taxonomy_category',
								'post_author',
								'price',
								'color',
							],
							sorts: [ 'relevance', 'newest' ],
							date: true,
						},
					},
					postTypes: [
						{ slug: 'post', label: 'Posts' },
						{ slug: 'page', label: 'Pages' },
					],
					facetLabels: {
						taxonomy_category: 'Categories',
						post_author: 'Authors',
						price: 'Price',
						color: 'Color',
					},
				}
			)
		).toEqual( {
			postTypes: [
				{ slug: 'post', label: 'Posts' },
				{ slug: 'page', label: 'Pages' },
			],
			sorts: [ 'relevance', 'newest' ],
			defaultSort: 'newest',
			showDate: true,
			facets: [
				{ field: 'taxonomy_category', label: 'Categories' },
				{ field: 'post_author', label: 'Authors' },
				{ field: 'price', label: 'Price' },
			],
		} );
	} );

	it( 'omits disabled controls and fields outside the selected profile', () => {
		expect(
			buildEditorPreview(
				{
					showTypeFilter: false,
					showFacets: false,
					showAuthorFilter: true,
					showCustomFields: false,
					showDateFilter: false,
					showSort: false,
				},
				{
					profiles: {
						all: {
							facets: [
								'taxonomy_category',
								'post_author',
								'price',
							],
							sorts: [ 'relevance', 'newest' ],
							date: true,
						},
					},
					postTypes: [ { slug: 'post', label: 'Posts' } ],
				}
			)
		).toEqual( {
			postTypes: [],
			sorts: [],
			defaultSort: 'relevance',
			showDate: false,
			facets: [ { field: 'post_author', label: 'post_author' } ],
		} );
	} );
} );

describe( 'buildPayload', () => {
	it( 'searches all types with relevance, highlighting and no count by default', () => {
		const payload = buildPayload( baseCtx );
		expect( payload ).toEqual( {
			q: 'Hello',
			postTypes: 'all',
			page: { number: 2, size: 5 },
			attributesToHighlight: [ 'post_title', 'post_content' ],
			highlightStartTag: '<mark>',
			highlightEndTag: '</mark>',
			attributesToCrop: [ 'post_content' ],
			cropLength: 30,
		} );
	} );

	it( 'sends facets, an "in" filter and the sort for a single post type', () => {
		const payload = buildPayload( {
			...baseCtx,
			postType: 'post',
			sort: 'title_desc',
			selected: {
				taxonomy_category: [ 'News' ],
				taxonomy_post_tag: [],
				post_author: [ '14' ],
			},
		} );
		expect( payload.postTypes ).toEqual( [ 'post' ] );
		expect( payload.sort ).toEqual( [
			{ by: 'post_title', order: 'desc' },
		] );
		expect( payload.filter ).toEqual( {
			type: 'and',
			items: [
				{
					type: 'pred',
					field: 'taxonomy_category',
					op: 'in',
					value: [ 'News' ],
				},
				{
					type: 'pred',
					field: 'post_author',
					op: 'in',
					value: [ '14' ],
				},
			],
		} );
		expect( payload.facets.map( ( f ) => f.field ) ).toEqual( [
			'taxonomy_category',
			'taxonomy_post_tag',
			'post_author',
		] );
	} );

	it( 'drops a sort the selection does not allow', () => {
		expect(
			buildPayload( { ...baseCtx, sort: 'title_asc' } ).sort
		).toBeUndefined();
	} );

	it( 'omits facets when the profile has none', () => {
		const payload = buildPayload( {
			...baseCtx,
			selected: { taxonomy_category: [ 'News' ] },
		} );
		expect( payload.facets ).toBeUndefined();
		expect( payload.filter ).toBeUndefined();
	} );

	it( 'adds the date range when the date filter is shown and allowed', () => {
		const ctx = {
			...baseCtx,
			showDate: true,
			dateFrom: '2026-01-01',
			dateTo: '2026-06-30',
		};
		expect( buildPayload( ctx ).filter ).toEqual( {
			type: 'and',
			items: [
				{
					type: 'pred',
					field: 'post_date',
					op: 'gte',
					value: '2026-01-01',
				},
				{
					type: 'pred',
					field: 'post_date',
					op: 'lte',
					value: '2026-06-30 23:59:59',
				},
			],
		} );
		expect(
			buildPayload( { ...ctx, showDate: false } ).filter
		).toBeUndefined();
		expect(
			buildPayload( { ...ctx, postType: 'page' } ).filter
		).toBeUndefined();
	} );

	it( 'does not highlight or crop when highlighting is off', () => {
		const payload = buildPayload( { ...baseCtx, highlight: false } );
		expect( payload.attributesToHighlight ).toBeUndefined();
		expect( payload.attributesToCrop ).toBeUndefined();
	} );

	it( 'builds a light count-only request', () => {
		const payload = buildPayload(
			{
				...baseCtx,
				postType: 'post',
				selected: { taxonomy_category: [ 'News' ] },
			},
			{ countSearch: true, size: 1 }
		);
		expect( payload.countSearch ).toBe( true );
		expect( payload.page ).toEqual( { number: 1, size: 1 } );
		expect( payload.filter ).toBeDefined();
		expect( payload.facets ).toBeUndefined();
		expect( payload.attributesToHighlight ).toBeUndefined();
	} );
} );

describe( 'disjunctiveFacetPayloads', () => {
	it( 'counts each selected field without its own selection but with the other filters', () => {
		const requests = disjunctiveFacetPayloads( {
			...baseCtx,
			postType: 'post',
			sort: 'title_asc',
			selected: {
				taxonomy_category: [ 'News', 'Sport' ],
				taxonomy_post_tag: [],
				post_author: [ '14' ],
			},
		} );
		expect( requests.map( ( r ) => r.field ) ).toEqual( [
			'taxonomy_category',
			'post_author',
		] );
		const [ category, author ] = requests.map( ( r ) => r.payload );
		expect( category.page ).toEqual( { number: 1, size: 1 } );
		expect( category.sort ).toBeUndefined();
		expect( category.countSearch ).toBeUndefined();
		expect( category.facets ).toEqual( [
			{
				type: 'terms',
				field: 'taxonomy_category',
				size: 10,
				minCount: 1,
			},
		] );
		expect( category.filter.items.map( ( i ) => i.field ) ).toEqual( [
			'post_author',
		] );
		expect( author.filter.items ).toEqual( [
			{
				type: 'pred',
				field: 'taxonomy_category',
				op: 'in',
				value: [ 'News', 'Sport' ],
			},
		] );
	} );

	it( 'returns nothing without selections', () => {
		expect(
			disjunctiveFacetPayloads( { ...baseCtx, postType: 'post' } )
		).toEqual( [] );
	} );

	it( 'asks for more buckets for a tree facet', () => {
		const ctx = {
			...baseCtx,
			postType: 'post',
			facetTrees: { taxonomy_category: ' › ' },
			selected: { taxonomy_category: [ 'News' ] },
		};
		expect(
			buildPayload( ctx ).facets.map( ( f ) => [ f.field, f.size ] )
		).toEqual( [
			[ 'taxonomy_category', 50 ],
			[ 'taxonomy_post_tag', 10 ],
			[ 'post_author', 10 ],
		] );
		expect(
			disjunctiveFacetPayloads( ctx )[ 0 ].payload.facets[ 0 ].size
		).toBe( 50 );
	} );
} );

describe( 'mergeFacetOverrides', () => {
	const main = {
		taxonomy_category: { buckets: [ { value: 'Rare', count: 2 } ] },
		post_author: { buckets: [ { value: '1', count: 2 } ] },
	};

	it( 'replaces a distribution but keeps selected values missing from it', () => {
		const merged = mergeFacetOverrides(
			main,
			[
				[
					'taxonomy_category',
					{ buckets: [ { value: 'News', count: 9 } ] },
				],
			],
			{ taxonomy_category: [ 'Rare', 'Gone' ] }
		);
		expect( merged.taxonomy_category.buckets ).toEqual( [
			{ value: 'News', count: 9 },
			{ value: 'Rare', count: 2 },
		] );
		expect( merged.taxonomy_category.loaded ).toBe( 1 );
		expect( merged.post_author ).toBe( main.post_author );
	} );

	it( 'keeps the main distribution when the override failed', () => {
		expect(
			mergeFacetOverrides( main, [ [ 'post_author', undefined ] ], {
				post_author: [ '1' ],
			} )
		).toEqual( main );
	} );
} );

describe( 'dateRangeItems', () => {
	it( 'uses only valid dates and makes the end date inclusive', () => {
		expect( dateRangeItems( '', '' ) ).toEqual( [] );
		expect( dateRangeItems( 'yesterday', '2026-2-1' ) ).toEqual( [] );
		expect( dateRangeItems( '', '2026-02-01' ) ).toEqual( [
			{
				type: 'pred',
				field: 'post_date',
				op: 'lte',
				value: '2026-02-01 23:59:59',
			},
		] );
	} );
} );

describe( 'pruneSelected', () => {
	it( 'ignores inherited and non-array selections for custom fields', () => {
		const fields = [ 'constructor', 'toString', '__proto__' ];
		const selected = {};
		const facets = Object.fromEntries(
			fields.map( ( field ) => [
				field,
				{ buckets: [ { value: 'A', count: 1 } ] },
			] )
		);
		fields.forEach( ( field ) => {
			expect( selectedValues( selected, field ) ).toEqual( [] );
		} );
		expect(
			selectedValues( { constructor: 'bad' }, 'constructor' )
		).toEqual( [] );
		expect( pruneSelected( selected, fields ) ).toEqual( {} );
		const ctx = {
			...baseCtx,
			profiles: { all: { facets: fields, sorts: [ 'relevance' ] } },
		};
		expect( buildPayload( ctx ).filter ).toBeUndefined();
		expect(
			buildFacetGroups( fields, facets, selected, {} ).map(
				( g ) => g.label
			)
		).toEqual( fields );
		const own = Object.fromEntries(
			fields.map( ( field ) => [ field, [ 'A' ] ] )
		);
		expect( pruneSelected( own, fields ) ).toEqual( own );
		expect(
			buildPayload( { ...ctx, selected: own } ).filter.items
		).toHaveLength( 3 );
		expect( buildFacetGroups( fields, {}, own, {} ) ).toHaveLength( 3 );
	} );

	it( 'keeps only non-empty selections for allowed fields', () => {
		expect(
			pruneSelected(
				{
					taxonomy_category: [ 'News' ],
					taxonomy_post_tag: [],
					other: [ 'x' ],
				},
				[ 'taxonomy_category', 'taxonomy_post_tag' ]
			)
		).toEqual( { taxonomy_category: [ 'News' ] } );
	} );
} );

describe( 'buildFacetGroups', () => {
	it( 'keeps field order, skips empty groups and keeps selected values visible', () => {
		const groups = buildFacetGroups(
			[ 'taxonomy_category', 'taxonomy_post_tag' ],
			{
				taxonomy_category: {
					type: 'terms',
					buckets: [ { value: 'News', count: 3 } ],
				},
			},
			{ taxonomy_category: [ 'Sport' ] },
			{ taxonomy_category: 'Categories' }
		);
		expect( groups ).toEqual( [
			{
				field: 'taxonomy_category',
				label: 'Categories',
				buckets: [
					{
						value: 'News',
						label: 'News',
						count: 3,
						depth: 0,
						parentLabel: '',
					},
					{
						value: 'Sport',
						label: 'Sport',
						count: 0,
						depth: 0,
						parentLabel: '',
					},
				],
				total: 0,
				shown: 1,
				more: false,
				expanded: false,
			},
		] );
	} );

	it( 'reports more values than returned, counted before selected values are added', () => {
		const facets = {
			author: {
				buckets: [
					{ value: 'Aasen', count: 3 },
					{ value: 'Berg', count: 2 },
				],
				total: 3,
			},
		};
		const [ group ] = buildFacetGroups(
			[ 'author' ],
			facets,
			{ author: [ 'Dahl' ] },
			{},
			{},
			{},
			{ author: true }
		);
		expect( group ).toMatchObject( {
			total: 3,
			shown: 2,
			more: true,
			expanded: true,
		} );
		expect( group.buckets ).toHaveLength( 3 );
		expect(
			buildFacetGroups(
				[ 'author' ],
				{ author: { ...facets.author, total: 2 } },
				{}
			)[ 0 ]
		).toMatchObject( { more: false, expanded: false } );
	} );

	it( 'counts only loaded values when a selected value was merged in', () => {
		const merged = mergeFacetOverrides(
			{
				author: {
					buckets: [ { value: 'Rare', count: 1 } ],
					total: 1500,
				},
			},
			[
				[
					'author',
					{
						buckets: [
							{ value: 'Aasen', count: 3 },
							{ value: 'Berg', count: 2 },
						],
						total: 1500,
					},
				],
			],
			{ author: [ 'Rare' ] }
		);
		const [ group ] = buildFacetGroups(
			[ 'author' ],
			merged,
			{ author: [ 'Rare' ] },
			{},
			{},
			{},
			{ author: true }
		);
		expect( group.buckets.map( ( b ) => b.value ) ).toEqual( [
			'Aasen',
			'Berg',
			'Rare',
		] );
		expect( group ).toMatchObject( { shown: 2, total: 1500, more: true } );
	} );

	it( 'labels values, e.g. author IDs with names, and falls back to the value', () => {
		const groups = buildFacetGroups(
			[ 'post_author' ],
			{
				post_author: {
					buckets: [
						{ value: 1, count: 4 },
						{ value: '99', count: 1 },
						{ value: 'constructor', count: 1 },
					],
				},
			},
			{},
			{ post_author: 'Authors' },
			{ post_author: { 1: 'Per' } }
		);
		expect( groups[ 0 ].buckets ).toEqual( [
			{ value: '1', label: 'Per', count: 4, depth: 0, parentLabel: '' },
			{ value: '99', label: '99', count: 1, depth: 0, parentLabel: '' },
			{
				value: 'constructor',
				label: 'constructor',
				count: 1,
				depth: 0,
				parentLabel: '',
			},
		] );
	} );

	it( 'orders a tree facet with children under their parent', () => {
		const groups = buildFacetGroups(
			[ 'subject' ],
			{
				subject: {
					buckets: [
						{ value: 'Law', count: 5 },
						{ value: 'Law › Civil', count: 2 },
						{ value: 'Art', count: 7 },
						{ value: 'Law › Public', count: 3 },
						{ value: 'Music › Jazz', count: 9 },
					],
				},
			},
			{ subject: [ 'Art › Film' ] },
			{},
			{},
			{ subject: ' › ' }
		);
		expect(
			groups[ 0 ].buckets.map( ( b ) => [
				b.value,
				b.label,
				b.depth,
				b.parentLabel,
			] )
		).toEqual( [
			[ 'Music › Jazz', 'Music › Jazz', 0, '' ],
			[ 'Art', 'Art', 0, '' ],
			[ 'Art › Film', 'Film', 1, 'Art › ' ],
			[ 'Law', 'Law', 0, '' ],
			[ 'Law › Public', 'Public', 1, 'Law › ' ],
			[ 'Law › Civil', 'Civil', 1, 'Law › ' ],
		] );
	} );
} );

describe( 'sanitizeHighlight', () => {
	it( 'keeps mark and em without attributes and flattens anything else', () => {
		expect(
			sanitizeHighlight(
				'<mark class="x">Hi</mark> <img src=x onerror=alert(1)><b>bold</b><script>bad()</script><em onclick="x">e</em>',
				document
			)
		).toBe( '<mark>Hi</mark> boldbad()<em>e</em>' );
	} );
} );

describe( 'toResult', () => {
	const opts = { highlight: true, showExcerpt: true, untitled: '(no title)' };

	it( 'uses sanitised highlighted fields when present', () => {
		const result = toResult(
			{
				id: 7,
				post_type: 'post',
				post_type_label: 'Posts',
				title: 'Hello',
				url: 'https://example.com/hello/',
				excerpt: 'plain',
				_formatted: {
					post_title: '<mark>Hello</mark>',
					post_content: '…say <mark>hello</mark><i>!</i>',
				},
			},
			opts,
			document
		);
		expect( result ).toEqual( {
			id: 'post:7',
			url: 'https://example.com/hello/',
			typeLabel: 'Posts',
			titleHtml: '<mark>Hello</mark>',
			excerptHtml: '…say <mark>hello</mark>!',
			meta: [],
		} );
	} );

	it( 'keeps meta lines with a value as text', () => {
		const result = toResult(
			{
				id: 4,
				title: 'Book',
				meta: [
					{ label: 'Author', value: ' <b>Ann</b> ' },
					{ label: 'Year', value: '' },
					null,
					{ value: 2010 },
				],
			},
			opts,
			document
		);
		expect( result.meta ).toEqual( [
			{ key: '0', label: 'Author', value: '<b>Ann</b>' },
			{ key: '2', label: '', value: '2010' },
		] );
	} );

	it( 'escapes plain fields and decodes entities once', () => {
		const result = toResult(
			{
				id: 1,
				post_type: 'page',
				title: 'Tom &amp; Jerry&#8217;s <b>show</b>',
				excerpt: 'A &lt;tag&gt;',
			},
			{ ...opts, highlight: false },
			document
		);
		expect( result.titleHtml ).toBe(
			'Tom &amp; Jerry’s &lt;b&gt;show&lt;/b&gt;'
		);
		expect( result.excerptHtml ).toBe( 'A &lt;tag&gt;' );
	} );

	it( 'uses the plain excerpt when the content had no match to crop around', () => {
		const result = toResult(
			{
				id: 3,
				post_type: 'page',
				title: 'Hello',
				excerpt: 'Short excerpt',
				_formatted: {
					post_title: '<mark>Hello</mark>',
					post_content: 'The whole uncropped post body …',
				},
			},
			opts,
			document
		);
		expect( result.titleHtml ).toBe( '<mark>Hello</mark>' );
		expect( result.excerptHtml ).toBe( 'Short excerpt' );
	} );

	it( 'falls back to the untitled label and hides the excerpt when off', () => {
		const result = toResult(
			{ id: 2, title: '' },
			{ ...opts, showExcerpt: false },
			document
		);
		expect( result.titleHtml ).toBe( '(no title)' );
		expect( result.excerptHtml ).toBe( '' );
	} );
} );

describe( 'helpers', () => {
	it( 'decodes entities', () => {
		expect( decodeEntities( 'a &amp; b', document ) ).toBe( 'a & b' );
	} );

	it( 'formats positional and sequential placeholders', () => {
		expect( format( 'Page %1$d of %2$d', 2, 5 ) ).toBe( 'Page 2 of 5' );
		expect( format( '%d results', 3 ) ).toBe( '3 results' );
	} );
} );

describe( 'toggleCustomField', () => {
	const eligible = [ 'color', 'size' ];

	it( 'starts from every eligible field when nothing is saved', () => {
		expect(
			toggleCustomField( undefined, eligible, 'color', false )
		).toEqual( [ 'size' ] );
	} );

	it( 'adds and removes fields from a saved selection', () => {
		expect( toggleCustomField( [], eligible, 'size', true ) ).toEqual( [
			'size',
		] );
		expect(
			toggleCustomField( [ 'size' ], eligible, 'size', false )
		).toEqual( [] );
	} );

	it( 'keeps saved fields that are no longer eligible', () => {
		expect(
			toggleCustomField( [ 'old', 'color' ], eligible, 'size', true )
		).toEqual( [ 'old', 'color', 'size' ] );
	} );
} );

describe( 'URL state', () => {
	const urlCtx = {
		...baseCtx,
		q: ' Søk, med komma ',
		postType: 'post',
		sort: 'title_asc',
		defaultSort: 'relevance',
		page: 3,
		showDate: true,
		showTypes: true,
		showSort: true,
		dateFrom: '2020-01-01',
		dateTo: 'bad',
		selected: {
			taxonomy_category: [ 'A, B', 'Øst & vest' ],
			post_author: [ '7' ],
			unknown: [ 'x' ],
		},
	};

	it( 'writes prefixed params, keeps others and drops defaults', () => {
		const params = writeUrlState(
			new URLSearchParams( 's=keep&lq=old&lf_old=1&lpage=9' ),
			urlCtx
		);
		expect( [ ...params ] ).toEqual( [
			[ 's', 'keep' ],
			[ 'lq', 'Søk, med komma' ],
			[ 'ltype', 'post' ],
			[ 'lsort', 'title_asc' ],
			[ 'lfrom', '2020-01-01' ],
			[ 'lf_taxonomy_category', 'A, B' ],
			[ 'lf_taxonomy_category', 'Øst & vest' ],
			[ 'lf_post_author', '7' ],
			[ 'lpage', '3' ],
		] );
		expect(
			writeUrlState( new URLSearchParams(), {
				...baseCtx,
				page: 1,
				defaultSort: 'relevance',
			} ).toString()
		).toBe( 'lq=Hello' );
	} );

	it( 'removes every block param when the query is empty', () => {
		const params = writeUrlState(
			new URLSearchParams( 'lq=a&lf_x=1&lpage=2&p=5' ),
			{ ...urlCtx, q: '  ' }
		);
		expect( params.toString() ).toBe( 'p=5' );
	} );

	it( 'round-trips through the URL string', () => {
		const query = writeUrlState( new URLSearchParams(), urlCtx ).toString();
		expect( readUrlState( new URLSearchParams( query ), urlCtx ) ).toEqual(
			{
				q: 'Søk, med komma',
				postType: 'post',
				sort: 'title_asc',
				dateFrom: '2020-01-01',
				dateTo: '',
				page: 3,
				selected: {
					taxonomy_category: [ 'A, B', 'Øst & vest' ],
					post_author: [ '7' ],
				},
			}
		);
	} );

	it( 'ignores invalid and hidden values on restore', () => {
		const ctx = { ...urlCtx, defaultSort: 'newest' };
		const read = ( query, extra = {} ) =>
			readUrlState( new URLSearchParams( query ), { ...ctx, ...extra } );

		expect(
			read(
				'lq=x&ltype=movie&lsort=bogus&lpage=0&lfrom=2020-1-1&lf_taxonomy_category=a'
			)
		).toEqual( {
			q: 'x',
			postType: 'all',
			sort: 'newest',
			dateFrom: '',
			dateTo: '',
			page: 1,
			// "all" has no facets, so the category is ignored.
			selected: {},
		} );
		expect( read( 'lq=x&lpage=-2' ).page ).toBe( 1 );
		expect( read( 'lq=x&lpage=2.5' ).page ).toBe( 1 );
		expect( read( 'lq=x&ltype=page&lsort=newest' ) ).toMatchObject( {
			postType: 'page',
			// The default sort is not allowed for pages.
			sort: 'relevance',
		} );
		expect(
			read( 'lq=x&ltype=post&lsort=oldest&lfrom=2020-01-01', {
				showTypes: false,
				showSort: false,
				showDate: false,
			} )
		).toMatchObject( { postType: 'all', sort: 'newest', dateFrom: '' } );
		expect(
			read(
				'lq=x&ltype=post&lf___proto__=1&lf_post_author=&lf_post_author=2&lf_post_author=2'
			).selected
		).toEqual( { post_author: [ '2' ] } );
		expect( read( '' ).q ).toBe( '' );
	} );

	it( 'cleans the restored query', () => {
		expect( cleanUrlQuery( '  a\u0000b\n ' ) ).toBe( 'a b' );
		expect( Array.from( cleanUrlQuery( 'ø'.repeat( 300 ) ) ) ).toHaveLength(
			256
		);
		expect( cleanUrlQuery( null ) ).toBe( '' );
	} );

	it( 'searches and writes the same capped query it restores', () => {
		const long = 'ø'.repeat( 300 );
		const capped = 'ø'.repeat( 256 );
		const ctx = { ...urlCtx, q: long };
		const query = writeUrlState( new URLSearchParams(), ctx );
		expect( query.get( 'lq' ) ).toBe( capped );
		expect( buildPayload( ctx ).q ).toBe( capped );
		expect( readUrlState( query, urlCtx ).q ).toBe( capped );
	} );

	it( 'ignores dates that do not exist', () => {
		const read = ( query ) =>
			readUrlState( new URLSearchParams( query ), urlCtx );
		expect( read( 'lq=x&lfrom=2026-02-31&lto=2026-99-99' ) ).toMatchObject(
			{ dateFrom: '', dateTo: '' }
		);
		expect( read( 'lq=x&lfrom=2024-02-29' ).dateFrom ).toBe( '2024-02-29' );
		expect( read( 'lq=x&lfrom=2023-02-29' ).dateFrom ).toBe( '' );
		expect( dateRangeItems( '2026-02-31', '2026-13-01' ) ).toEqual( [] );
		expect(
			writeUrlState( new URLSearchParams(), {
				...urlCtx,
				dateFrom: '2026-04-31',
			} ).has( 'lfrom' )
		).toBe( false );
	} );
} );

describe( 'counterReset', () => {
	it( 'resets list-item to one before the first number', () => {
		expect( counterReset( 11 ) ).toBe( 'list-item 10' );
		expect( counterReset( 1 ) ).toBe( 'list-item 0' );
		expect( counterReset( 0 ) ).toBe( 'list-item 0' );
	} );
} );

describe( 'facetSize', () => {
	it( 'asks for all values of an expanded facet, tree or not', () => {
		const trees = { subject: ' › ' };
		expect( facetSize( trees, 'author' ) ).toBe( 10 );
		expect( facetSize( trees, 'subject' ) ).toBe( 50 );
		expect( facetSize( trees, 'author', { author: true } ) ).toBe(
			ALL_FACET_SIZE
		);
		expect( facetSize( trees, 'subject', { subject: true } ) ).toBe(
			ALL_FACET_SIZE
		);
		expect( facetSize( trees, 'author', { author: false } ) ).toBe( 10 );
	} );

	it( 'is used for the main and the disjunctive facet requests', () => {
		const ctx = {
			...baseCtx,
			postType: 'post',
			selected: { post_author: [ '14' ] },
			expanded: { post_author: true },
		};
		const size = ( facets, field ) =>
			facets.find( ( f ) => f.field === field ).size;
		expect( size( buildPayload( ctx ).facets, 'post_author' ) ).toBe(
			ALL_FACET_SIZE
		);
		expect( size( buildPayload( ctx ).facets, 'taxonomy_category' ) ).toBe(
			10
		);
		const [ author ] = disjunctiveFacetPayloads( ctx );
		expect( author.payload.facets[ 0 ].size ).toBe( ALL_FACET_SIZE );
	} );
} );

describe( 'bucketMatches', () => {
	const bucket = { value: '42', label: 'Ørnulf Åsen' };

	it( 'matches the label or value without regard to case', () => {
		expect( bucketMatches( bucket, 'åSEN' ) ).toBe( true );
		expect( bucketMatches( bucket, '42' ) ).toBe( true );
		expect( bucketMatches( bucket, 'berg' ) ).toBe( false );
	} );

	it( 'matches everything for an empty filter', () => {
		expect( bucketMatches( bucket, '  ' ) ).toBe( true );
		expect( bucketMatches( bucket, undefined ) ).toBe( true );
	} );
} );
