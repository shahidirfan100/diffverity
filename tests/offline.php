<?php
if ( 'true' !== getenv( 'GITHUB_ACTIONS' ) || ! defined( 'ABSPATH' ) ) {
	exit;
}
add_filter( 'pre_http_request', static function ( $pre, $args, $url ) {
	if ( 'https://downloads.wordpress.org/plugins/reading-list.2.4.1.zip' === $url && ! empty( $args['filename'] ) ) {
		copy( WP_CONTENT_DIR . '/reading-list.zip', $args['filename'] );
		return array( 'response' => array( 'code' => 200, 'message' => 'OK' ), 'body' => '', 'headers' => array(), 'cookies' => array() );
	}
	return new WP_Error( 'fixture_timeout', 'Source unavailable during offline test.' );
}, 10, 3 );
