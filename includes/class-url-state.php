<?php
/**
 * Search state in the page URL.
 *
 * @package Soderlind\Plugin\LoupeSearchBlock
 */

namespace Soderlind\Plugin\LoupeSearchBlock;

defined( 'ABSPATH' ) || exit;

/**
 * The block keeps its search in prefixed URL parameters (see view.js). The
 * server only reads the query, to prefill the input before the script runs.
 */
final class Url_State {

	/**
	 * URL parameter with the query. Not a WordPress query var.
	 */
	public const QUERY_PARAM = 'lq';

	/**
	 * Longest query read from the URL, in characters. Same as lib.js.
	 */
	public const MAX_QUERY = 256;

	/**
	 * Whether a block on this page already syncs the URL.
	 *
	 * @var bool
	 */
	private static bool $claimed = false;

	/**
	 * Only the first block on a page syncs the URL, so several blocks never
	 * fight over the same parameters.
	 *
	 * @return bool True for the first caller.
	 */
	public static function claim(): bool {
		if ( self::$claimed ) {
			return false;
		}
		self::$claimed = true;
		return true;
	}

	/**
	 * Clean an unslashed query parameter: a string without control characters
	 * or invalid UTF-8, trimmed and capped. Escape it on output.
	 *
	 * @param mixed $value Raw value, e.g. wp_unslash( $_GET['lq'] ).
	 * @return string Query, or '' when the value is not a usable string.
	 */
	public static function query( $value ): string {
		if ( ! is_string( $value ) || ! mb_check_encoding( $value, 'UTF-8' ) ) {
			return '';
		}
		$value = trim( (string) preg_replace( '/[\x00-\x1F\x7F]/u', ' ', $value ) );
		return trim( mb_substr( $value, 0, self::MAX_QUERY, 'UTF-8' ) );
	}
}
