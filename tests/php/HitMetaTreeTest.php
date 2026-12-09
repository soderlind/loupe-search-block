<?php

use PHPUnit\Framework\TestCase;
use Soderlind\Plugin\LoupeSearchBlock\Config;
use Soderlind\Plugin\LoupeSearchBlock\Hit_Meta;

final class HitMetaTreeTest extends TestCase {

	public function test_meta_keeps_lines_with_a_scalar_value(): void {
		$this->assertSame(
			[
				[ 'label' => 'Author', 'value' => 'Ann' ],
				[ 'label' => '', 'value' => '2010' ],
			],
			Hit_Meta::lines(
				[
					[ 'label' => ' Author ', 'value' => ' Ann ' ],
					[ 'label' => 'Year', 'value' => '' ],
					[ 'label' => 'List', 'value' => [ 'a' ] ],
					'loose',
					[ 'value' => 2010 ],
				]
			)
		);
		$this->assertSame( [], Hit_Meta::lines( 'not a list' ) );
	}

	public function test_trees_only_for_shown_fields_with_a_separator(): void {
		$this->assertSame(
			[ 'subjects' => ' › ' ],
			Config::tree_separators(
				[ 'subjects', 'year' ],
				[ 'subjects' => ' › ', 'year' => '', 'hidden' => '/', 0 => ' › ' ]
			)
		);
		$this->assertSame( [], Config::tree_separators( [ 'subjects' ], null ) );
	}
}
