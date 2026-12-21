<?php
if ( ! defined( 'WP_CLI' ) || 'true' !== getenv( 'GITHUB_ACTIONS' ) ) {
	exit( 1 );
}
$settings = \DiffVerity\Plugin::settings();
update_option( 'diffverity_settings', array_merge( $settings, array( 'excluded_extensions' => array( 'txt' ), 'excluded_paths' => array( 'layout.css' ) ) ) );
$manager = new \DiffVerity\Scanner\Scan_Manager();
$state = $manager->start( 'plugin', 'reading-list' );
for ( $i = 0; $i < 10 && ! is_wp_error( $state ) && 'complete' !== $state['status']; $i++ ) {
	$state = $manager->step( $state['scan_id'] );
}
update_option( 'diffverity_settings', $settings );
if ( is_wp_error( $state ) || 'complete' !== $state['status'] ) {
	WP_CLI::error( 'Exclusion scan failed' );
}
WP_CLI::log( 'After excluding txt and layout.css: ' . wp_json_encode( $state['counts'] ) );
$paths = array_column( ( new \DiffVerity\Storage\Results_Repository() )->query( $state['scan_id'] ), 'relative_path' );
sort( $paths );
if ( array( 'local.css', 'reading-list.php' ) !== $paths ) {
	WP_CLI::error( 'Excluded paths leaked into results' );
}
