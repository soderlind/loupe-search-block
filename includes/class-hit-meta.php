<?php
/**
 * Label/value lines on search hits, e.g. author and year under a book title.
 *
 * @package Soderlind\Plugin\LoupeSearchBlock
 */

namespace Soderlind\Plugin\LoupeSearchBlock;

defined( 'ABSPATH' ) || exit;

/**
 * Adds `meta` to the hits of Loupe Search's POST /search response.
 */
final class Hit_Meta {

	public const ROUTE = '/loupe-search/v1/search';

	/**
	 * Add meta lines to each hit that a filter returns lines for.
	 *
	 * @param mixed            $response Result to send to the client.
	 * @param \WP_REST_Server  $server   Server instance.
	 * @param \WP_REST_Request $request  Request.
	 * @return mixed
	 */
	public static function add( $response, $server, $request ) {
		if (
			! $response instanceof \WP_REST_Response
			|| ! $request instanceof \WP_REST_Request
			|| self::ROUTE !== $request->get_route()
			|| ! has_filter( 'loupe_search_block_hit_meta' )
			|| $response->is_error()
		) {
			return $response;
		}

		$data = $response->get_data();
		if ( ! is_array( $data ) || empty( $data[ 'hits' ] ) || ! is_array( $data[ 'hits' ] ) ) {
			return $response;
		}

		foreach ( $data[ 'hits' ] as $i => $hit ) {
			if ( ! is_array( $hit ) || empty( $hit[ 'id' ] ) ) {
				continue;
			}
			/**
			 * Filters the label/value lines shown under a search hit.
			 *
			 * Values are shown as text. Lines without a value are dropped.
			 *
			 * @since 1.4.0
			 * @param array<int,array{label:string,value:string}> $meta Lines, empty by default.
			 * @param int                                          $id   Post ID.
			 * @param array<string,mixed>                          $hit  Hit from the response.
			 */
			$meta = self::lines( apply_filters( 'loupe_search_block_hit_meta', [], (int) $hit[ 'id' ], $hit ) );
			if ( $meta ) {
				$data[ 'hits' ][ $i ][ 'meta' ] = $meta;
			}
		}
		$response->set_data( $data );

		return $response;
	}

	/**
	 * Keep lines with a scalar, non-empty value.
	 *
	 * @param mixed $meta Filtered value.
	 * @return array<int,array{label:string,value:string}>
	 */
	public static function lines( $meta ): array {
		$out = [];
		foreach ( is_array( $meta ) ? $meta : [] as $line ) {
			if ( ! is_array( $line ) || ! isset( $line[ 'value' ] ) || ! is_scalar( $line[ 'value' ] ) ) {
				continue;
			}
			$value = trim( (string) $line[ 'value' ] );
			if ( '' === $value ) {
				continue;
			}
			$out[] = [
				'label' => isset( $line[ 'label' ] ) && is_scalar( $line[ 'label' ] ) ? trim( (string) $line[ 'label' ] ) : '',
				'value' => $value,
			];
		}
		return $out;
	}
}
