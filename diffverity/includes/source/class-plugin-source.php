<?php
/**
 * Official plugin checksum and package source.
 *
 * @package DiffVerity
 */

namespace DiffVerity\Source;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Uses WordPress.org plugin checksums for the exact installed version.
 */
final class Plugin_Source extends Package_Source {
	/**
	 * Gets exact-version WordPress.org plugin checksums.
	 *
	 * @param array $component Resolved plugin component.
	 * @return array<string,mixed>|\WP_Error
	 */
	public function get_manifest( array $component ) {
		$url  = 'https://downloads.wordpress.org/plugin-checksums/' . rawurlencode( $component['slug'] ) . '/' . rawurlencode( $component['version'] ) . '.json';
		$data = $this->client->get_json( $url, 'plugin:' . $component['slug'] . ':' . $component['version'] );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		if ( empty( $data['plugin'] ) || ! is_string( $data['plugin'] ) || $component['slug'] !== $data['plugin'] || empty( $data['version'] ) || ! is_string( $data['version'] ) || $component['version'] !== $data['version'] ) {
			return new \WP_Error( 'diffverity_plugin_checksum_identity_mismatch', __( 'The checksum response does not match the selected plugin and exact version.', 'diffverity-file-integrity-source-diff' ) );
		}
		if ( empty( $data['files'] ) || ! is_array( $data['files'] ) ) {
			return new \WP_Error( 'diffverity_plugin_checksums_malformed', __( 'The plugin checksum response does not contain a file manifest.', 'diffverity-file-integrity-source-diff' ) );
		}
		$main_file = isset( $component['main_file'] ) && is_string( $component['main_file'] ) ? str_replace( '\\', '/', ltrim( $component['main_file'], '/' ) ) : '';
		if ( '' === $main_file || ! isset( $data['files'][ $main_file ] ) || ! is_array( $data['files'][ $main_file ] ) ) {
			return new \WP_Error( 'diffverity_plugin_checksum_entry_missing', __( 'The checksum response does not include the selected plugin entry file.', 'diffverity-file-integrity-source-diff' ) );
		}
		$files     = array();
		$algorithm = 'md5';
		foreach ( $data['files'] as $path => $hashes ) {
			if ( ! is_array( $hashes ) ) {
				return new \WP_Error( 'diffverity_invalid_checksum', __( 'A file in the release manifest has no usable checksum. Retry the scan when a complete manifest is available.', 'diffverity-file-integrity-source-diff' ) );
			}
			$sha256 = isset( $hashes['sha256'] ) ? $this->checksum_list( $hashes['sha256'], 64 ) : array();
			$md5    = isset( $hashes['md5'] ) ? $this->checksum_list( $hashes['md5'], 32 ) : array();
			if ( $sha256 ) {
				$accepted  = $sha256;
				$file_algo = 'sha256';
				$algorithm = 'sha256';
			} elseif ( $md5 ) {
				$accepted  = $md5;
				$file_algo = 'md5';
			} else {
				return new \WP_Error( 'diffverity_invalid_checksum', __( 'A file in the release manifest has no usable checksum. Retry the scan when a complete manifest is available.', 'diffverity-file-integrity-source-diff' ) );
			}
			$files[ str_replace( '\\', '/', ltrim( $path, '/' ) ) ] = array(
				'hash'      => $accepted[0],
				'hashes'    => $accepted,
				'algorithm' => $file_algo,
				'size'      => 0,
			);
		}
		return array(
			'files'       => $files,
			'algorithm'   => $algorithm,
			'source_root' => '',
			'temp_root'   => '',
			'trust'       => $this->get_trust_level(),
		);
	}

	/**
	 * Normalizes a scalar or array checksum field from WordPress.org.
	 *
	 * WordPress.org can publish multiple accepted hashes for one plugin file.
	 * Each hash represents an official package variant and must be retained.
	 *
	 * @param mixed $value Checksum value or values.
	 * @param int   $length Expected hexadecimal length.
	 * @return array<int,string>
	 */
	private function checksum_list( $value, $length ) {
		$values = is_array( $value ) ? $value : array( $value );
		$valid  = array();
		foreach ( $values as $checksum ) {
			if ( ! is_string( $checksum ) ) {
				continue;
			}
			$checksum = strtolower( trim( (string) $checksum ) );
			if ( strlen( $checksum ) === $length && ctype_xdigit( $checksum ) ) {
				$valid[] = $checksum;
			}
		}
		return array_values( array_unique( $valid ) );
	}

	/** {@inheritDoc} */
	public function get_trust_level() {
		return 'Officially Verified';
	}

	/**
	 * Builds the exact plugin package URL.
	 *
	 * @param array $component Resolved plugin component.
	 * @return string
	 */
	protected function package_url( array $component ) {
		return 'https://downloads.wordpress.org/plugins/' . rawurlencode( $component['slug'] ) . '.' . rawurlencode( $component['version'] ) . '.zip';
	}
}
