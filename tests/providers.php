<?php
if ( ! defined( 'WP_CLI' ) || 'true' !== getenv( 'GITHUB_ACTIONS' ) ) {
	exit( 1 );
}
if ( 50 !== \DiffVerity\Plugin::settings()['files_per_batch'] || '1.2.4' === DIFFVERITY_VERSION ) {
	WP_CLI::error( 'Update lost settings or failed to load' );
}
WP_CLI::log( 'Updated active 1.2.4 to ' . DIFFVERITY_VERSION . ' with settings intact' );
wp_set_current_user( get_user_by( 'login', 'ci-admin' )->ID );
foreach ( array( 'plugin' => 'classic-editor', 'core' => 'wordpress-core', 'theme' => get_stylesheet() ) as $type => $slug ) {
	$manager = new \DiffVerity\Scanner\Scan_Manager();
	$start = microtime( true );
	$state = $manager->start( $type, $slug );
	for ( $i = 0; $i < 200 && ! is_wp_error( $state ) && 'complete' !== $state['status']; $i++ ) {
		$state = $manager->step( $state['scan_id'] );
	}
	if ( is_wp_error( $state ) || 'complete' !== $state['status'] ) {
		WP_CLI::error( 'Live scan failed for ' . $slug );
	}
	WP_CLI::log( sprintf( 'LIVE %s %.2fs peak %.1fMiB %s', $slug, microtime( true ) - $start, memory_get_peak_usage( true ) / MB_IN_BYTES, wp_json_encode( $state['counts'] ) ) );
	$results = new \DiffVerity\Storage\Results_Repository();
	foreach ( array_slice( $results->query( $state['scan_id'] ), 0, 5 ) as $row ) {
		if ( 'Verified' !== $row['status'] ) {
			WP_CLI::log( $row['relative_path'] . ' ' . $row['message'] );
		}
	}
}
