# DiffVerity roadmap

## WordPress.org priorities for 12 December 2026

GitHub readme stable tag **1.2.4**. [Directory snapshot](https://wordpress.org/plugins/diffverity-file-integrity-source-diff/) **1.2.4**, fewer than 10 active installations.

Help a maintainer decide whether a change is a deliberate customization, a version mismatch or missing evidence. Keep the inspection read-only.

### Alternatives a user might consider

| Directory listing | Documented workflow | Active installs |
| --- | --- | --- |
| [Listing](https://wordpress.org/plugins/website-file-changes-monitor/) | Melapress File Monitor alerts administrators about file and permission changes. | 5,000+ |
| [Listing](https://wordpress.org/plugins/wordfence/) | Wordfence combines file comparisons with a malware scanner and firewall. | 5+ million |

These are published descriptions and rounded install bands observed on the review date. They do not measure search position or comparative performance.

### Next two decisions

1. **First release check** — Create offline fixtures for exact releases, a local baseline, an unavailable source and a changed file. Require zero false mismatch labels for unavailable sources.
2. **Next milestone** — Time the first diff and subsequent pages on a small plugin and a large theme. Verify the evidence source survives pagination and CSV export. Confirm installed files stay byte-identical.

### Listing experiment

- **Proposed short description** — Compare WordPress files with release sources or a local baseline. Inspect line changes and see where the evidence came from.
- **First screenshot** — Show the same file as unchanged, edited and unavailable. Keep the source version and trust label visible beside the diff.
- **FAQ to answer** — Does a missing checksum mean my plugin has been modified?

Record the first 20 WordPress.org results for “WordPress plugin file changes” in the same locale each week for eight weeks. Record absence as outside the first 20. Keep the slug fixed. Compare four weeks before and after the description change, log release dates and track the public install band. Treat 10+ active installs as a planning target, not a prediction. If visibility improves without a band change, observe five first-time users attempting the pictured task before adding features.

This roadmap focuses on making the existing comparison workflow easier to verify and maintain. It does not change the plugin's read-only scope. No dates are set until the work and test capacity are agreed.

## 1. Automated regression coverage

- Add isolated tests for checksum parsing, component classification, path normalization, diff escaping, CSV formula handling, and result pagination.
- Add WordPress integration tests for activation, table upgrades, scan cancellation, baseline retention, exports, and uninstall behavior.
- Exercise the minimum supported WordPress and PHP versions, plus the current stable releases.

**Ready when:** the suite runs in CI on every change, covers the main scanner and persistence paths, and reports failures without calling live WordPress.org services.

## 2. Source-provider resilience

- Build deterministic fixtures for checksum, package, timeout, malformed-response, and unavailable-source cases.
- Verify that every result label and exported record retains the source version and comparison evidence needed to explain the result.
- Keep network access limited to documented WordPress.org endpoints and keep installed file contents local.

**Ready when:** tests cover successful, partial, and failed provider responses, and each outcome produces a truthful status without converting an unavailable source into a mismatch.

## 3. Large-site and recovery checks

- Measure scan time and memory with large synthetic component trees and many file results.
- Exercise expired locks, interrupted requests, repeated cancellation, history retention, and pagination at page boundaries.
- Review the bounded file, package, and diff limits against those measurements.

**Ready when:** documented resource limits hold under the agreed test fixtures, scans can be resumed or cancelled safely, and old history is pruned without removing current records.

## 4. Admin usability and accessibility

- Test the scan, filter, pagination, export, baseline, and evidence-dialog paths with keyboard and screen-reader checks.
- Check tables and forms at narrow admin widths, browser zoom, and high-contrast settings.
- Use support feedback to prioritize improvements to evidence explanations and error messages.

**Ready when:** all actions remain keyboard operable, focus is visible and restored after dialogs, errors are announced, and no required data is hidden at narrow widths.

## 5. Release discipline

- Keep the plugin package free of development-only files and verify its contents against the WordPress.org SVN release layout.
- Run PHP lint, Plugin Check, readme validation, and the supported WordPress/PHP integration matrix before a release.
- Compare the package, Git tag, and WordPress.org SVN tag after publication.

**Ready when:** release checks are recorded with versions and outcomes, and the published tag and downloadable package contain the same reviewed source.

## Product boundary

DiffVerity reports file comparison evidence. It does not declare a site safe or compromised, repair files, delete files, block requests, or replace a malware scanner. Any future expansion should keep those limits visible and require a separate product decision.


## Browser release gate

- Run Chrome DevTools console, uncaught exception, network response and request failure checks against disposable WordPress 6.2/PHP 7.4 and WordPress 7.2/PHP 8.4, alongside the existing PHP 8.2 compatibility pass. Gate GitHub release publishing on the successful exact-commit main run of the test workflow.
- Cover native admin settings persistence, private local-baseline creation, changed-file investigation, keyboard focus and Escape, CSV evidence, forbidden subscriber and invalid-nonce requests, no frontend assets or file mutations, and desktop/tablet/mobile overflow checks. Record diagnostic timing, screenshots, network JSON and trace. No claims of speed or broad security certification from a small fixture.

- The initial 390px Scan screen test reproduced a 424px document width (46px plugin overflow). The localized select min/max width rule is intended to fix this without hiding overflow or changing data or behavior; CI reruns every screen and viewport to validate it.

- All 30 current-version viewport observations then passed with zero overflow, but the PHP 8.4 log gate reproduced the CSV export deprecation at both `fputcsv` calls. Explicitly specify the historical separator, enclosure and escape to preserve the existing CSV dialect across PHP 7.4 and 8.4. The browser export check and plugin-specific PHP diagnostics remain required; consider RFC-only escaping separately with compatibility fixtures.
