<?php
// Run only in the disposable Actions install.
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'true' !== getenv( 'GITHUB_ACTIONS' ) || realpath( ABSPATH ) !== realpath( getenv( 'RUNNER_TEMP' ) . '/wp72' ) ) {
	exit( 1 );
}
wp_set_current_user( get_user_by( 'login', 'ci-admin' )->ID );
function dv_check( $condition, $label ) {
	if ( ! $condition ) {
		WP_CLI::error( $label );
	}
	WP_CLI::log( $label );
}
function dv_ok( $value ) {
	if ( is_wp_error( $value ) ) {
		WP_CLI::error( $value->get_error_message() );
	}
	return $value;
}
function dv_scan() {
	$manager = new \DiffVerity\Scanner\Scan_Manager();
	$state = dv_ok( $manager->start( 'plugin', 'reading-list' ) );
	for ( $i = 0; $i < 15; $i++ ) {
		$state = dv_ok( $manager->step( $state['scan_id'] ) );
		if ( 'complete' === $state['status'] ) {
			return iterator_to_array( ( new \DiffVerity\Storage\Results_Repository() )->iterate( $state['scan_id'] ), false );
		}
	}
	WP_CLI::error( 'Scan did not finish' );
}
$dir = WP_PLUGIN_DIR . '/reading-list';
dv_check( mkdir( $dir ), 'Created isolated plugin' );
$release = array(
	'reading-list.php' => "<?php\n/*\nPlugin Name: Reading List\nVersion: 2.4.1\n*/\n",
	'layout.css' => ".reading-list {\n    display: grid;\n    gap: 12px;\n    padding: 8px;\n}\n",
	'notes.txt' => "First edition\n",
);
for ( $i = 1; $i <= 101; $i++ ) {
	$release[ sprintf( 'entry-%03d.txt', $i ) ] = "Book $i\n";
}
$manifest = array( 'plugin' => 'reading-list', 'version' => '2.4.1', 'files' => array() );
$zip = new ZipArchive();
$zip->open( WP_CONTENT_DIR . '/reading-list.zip', ZipArchive::CREATE );
foreach ( $release as $file => $body ) {
	file_put_contents( "$dir/$file", $body );
	$zip->addFromString( "reading-list/$file", $body );
	$manifest['files'][ $file ] = array( 'sha256' => hash( 'sha256', $body ) );
}
$zip->close();
wp_cache_delete( 'plugins', 'plugins' );
wp_mkdir_p( WPMU_PLUGIN_DIR );
$mock = WPMU_PLUGIN_DIR . '/offline.php';
copy( getenv( 'GITHUB_WORKSPACE' ) . '/tests/offline.php', $mock );
require $mock;
$key = 'diffverity_http_' . md5( 'plugin:reading-list:2.4.1' );
$manager = new \DiffVerity\Scanner\Scan_Manager();
$start = dv_ok( $manager->start( 'plugin', 'reading-list' ) );
dv_check( is_wp_error( $manager->start() ), 'Concurrent start blocked' );
dv_ok( $manager->cancel( $start['scan_id'] ) );
dv_check( ! get_transient( 'diffverity_scan_lock' ), 'Cancel released the lock' );
$rows = dv_scan();
dv_check( 1 === count( $rows ) && 'Source Unavailable' === $rows[0]['status'] && '' === $rows[0]['source_version'], 'Timeout produces no false differences' );
$bad = $manifest;
$bad['files']['notes.txt'] = array( 'md5' => 'invalid' );
set_transient( $key, $bad, 3600 );
$rows = dv_scan();
dv_check( 1 === count( $rows ) && 'Source Unavailable' === $rows[0]['status'], 'Malformed entry produces no false differences' );
delete_transient( $key );
$component = ( new \DiffVerity\Scanner\Component_Registry() )->resolve( 'plugin', 'reading-list' );
$component['version'] = '2.4.0';
dv_ok( ( new \DiffVerity\Storage\Baseline_Repository() )->create( $component ) );
$rows = dv_scan();
dv_check( 'Local Baseline' === $rows[0]['trust_source'] && '2.4.0' === $rows[0]['source_version'] && 'Baseline Changed' === $rows[0]['status'], 'Baseline retains original version across update' );
set_transient( $key, $manifest, 3600 );
$rows = dv_scan();
dv_check( 104 === count( $rows ) && array( 'Verified' ) === array_unique( array_column( $rows, 'status' ) ), 'Exact release verified' );
$edited = str_replace( '12px', '24px', $release['layout.css'] );
file_put_contents( "$dir/layout.css", $edited );
unlink( "$dir/notes.txt" );
file_put_contents( "$dir/local.css", '.title { margin: 0; }' );
$rows = dv_scan();
dv_check( array( 'Modified', 'Missing', 'Unexpected' ) === array_slice( array_column( $rows, 'status' ), 0, 3 ), 'Edited, missing and additional files distinguished' );
$diff = new \DiffVerity\Diff\Diff_Engine();
$start = microtime( true );
$result = dv_ok( $diff->compare( $rows[0] ) );
dv_check( 'text' === $result['kind'], sprintf( 'First diff %.1f ms', 1000 * ( microtime( true ) - $start ) ) );
$stale = $rows[0];
$stale['trusted_hash'] = str_repeat( '0', 64 );
dv_check( 'diffverity_reference_changed' === $diff->compare( $stale )->get_error_code(), 'Source drift blocked' );
file_put_contents( "$dir/layout.css", $edited . "\n" );
dv_check( 'diffverity_local_changed' === $diff->compare( $rows[0] )->get_error_code(), 'Local drift blocked' );
file_put_contents( "$dir/layout.css", $edited );
dv_check( 105 === count( $rows ) && '2.4.1' === $rows[100]['source_version'], 'Evidence persists past first page' );
