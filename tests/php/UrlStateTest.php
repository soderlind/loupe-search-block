<?php

use PHPUnit\Framework\TestCase;
use Soderlind\Plugin\LoupeSearchBlock\Url_State;

final class UrlStateTest extends TestCase {

	public function test_query_is_cleaned_and_capped(): void {
		$this->assertSame( 'rett', Url_State::query( '  rett ' ) );
		$this->assertSame( 'a b', Url_State::query( "a\x00b\n" ) );
		$this->assertSame( '<script>"x"', Url_State::query( '<script>"x"' ), 'Escaping happens on output.' );
		$this->assertSame( Url_State::MAX_QUERY, mb_strlen( Url_State::query( str_repeat( 'ø', 300 ) ) ) );
		$this->assertSame( '', Url_State::query( [ 'rett' ] ) );
		$this->assertSame( '', Url_State::query( "\xC3\x28" ) );
	}

	public function test_only_the_first_block_claims_the_url(): void {
		$this->assertTrue( Url_State::claim() );
		$this->assertFalse( Url_State::claim() );
	}
}
