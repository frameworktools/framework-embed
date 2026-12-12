<?php
/**
 * Dependencies of the block editor script, which has no build step.
 *
 * @package FrameworkEmbed
 */

return array(
	'dependencies' => array( 'framework-embed', 'wp-api-fetch', 'wp-block-editor', 'wp-blocks', 'wp-components', 'wp-element', 'wp-i18n' ),
	'version'      => substr( md5_file( __DIR__ . '/index.js' ), 0, 12 ),
);
