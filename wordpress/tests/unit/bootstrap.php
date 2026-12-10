<?php
/**
 * Minimal WordPress stand-ins for unit tests of the plugin's glue code.
 * The end-to-end run (tests/e2e/run.sh) exercises real WordPress.
 */

declare(strict_types=1);

define('ABSPATH', __DIR__ . '/');
define('HOUR_IN_SECONDS', 3600);
define('DAY_IN_SECONDS', 86400);
define('WEEK_IN_SECONDS', 604800);
define('FRAMEWORK_EMBED_VERSION', 'test');
define('FRAMEWORK_EMBED_FILE', dirname(__DIR__, 2) . '/framework-embed.php');
define('FRAMEWORK_EMBED_DIR', dirname(__DIR__, 2));

require dirname(__DIR__, 3) . '/php/vendor/autoload.php';

/** Test state the stubs read and write. */
final class WP
{
    public static array $options = [];
    public static array $transients = [];
    public static array $filters = [];
    public static array $enqueued = [];
    public static array $errors = [];
    public static array $requests = [];
    public static mixed $remote = null;
    public static bool $canEdit = false;
    public static array $scheduled = [];
    public static string $currentFilter = '';

    public static function reset(): void
    {
        self::$options = self::$transients = self::$filters = self::$enqueued = self::$errors = self::$requests = self::$scheduled = [];
        self::$remote = null;
        self::$canEdit = false;
        self::$currentFilter = '';
    }
}

final class WP_Error
{
    public function __construct(public string $code = '', private string $message = '', public mixed $data = null) {}

    public function get_error_message(): string
    {
        return $this->message;
    }
}

function get_option($name, $default = false) { return WP::$options[$name] ?? $default; }
function get_transient($key) { return WP::$transients[$key][0] ?? false; }
function set_transient($key, $value, $ttl) { WP::$transients[$key] = [$value, $ttl]; return true; }
function delete_transient($key) { unset(WP::$transients[$key]); return true; }
function add_filter($name, $callback, $priority = 10, $args = 1) { WP::$filters[$name][] = $callback; return true; }
function remove_filter($name, $callback, $priority = 10) { WP::$filters[$name] = array_values(array_filter(WP::$filters[$name] ?? [], fn ($c) => $c !== $callback)); return true; }
function add_action($name, $callback, $priority = 10, $args = 1) { return add_filter($name, $callback, $priority, $args); }
function apply_filters($name, $value, ...$args) { foreach (WP::$filters[$name] ?? [] as $callback) { $value = $callback($value, ...$args); } return $value; }
function has_filter($name, $callback = false) { return false; }
function current_filter() { return WP::$currentFilter; }
function current_user_can($cap) { return WP::$canEdit; }
function wp_enqueue_style($handle) { WP::$enqueued[] = "style:{$handle}"; }
function wp_enqueue_script($handle) { WP::$enqueued[] = "script:{$handle}"; }
function wp_parse_url($url, $component = -1) { return parse_url($url, $component); }
function home_url($path = '') { return 'https://site.example' . $path; }
function is_wp_error($thing) { return $thing instanceof WP_Error; }
function wp_safe_remote_get($url, $args) { WP::$requests[] = ['url' => $url, 'args' => $args, 'external' => apply_filters('http_request_host_is_external', false, parse_url($url, PHP_URL_HOST), $url), 'ports' => apply_filters('http_allowed_safe_ports', [80, 443, 8080], parse_url($url, PHP_URL_HOST), $url)]; return WP::$remote; }
function wp_remote_retrieve_response_code($answer) { return $answer['response']['code']; }
function wp_remote_retrieve_headers($answer) { return $answer['headers']; }
function wp_remote_retrieve_body($answer) { return $answer['body']; }
function esc_url($url, $protocols = null) { return preg_match('#^https?://#i', $url) ? htmlspecialchars($url, ENT_QUOTES) : ''; }
function esc_html($text) { return htmlspecialchars((string) $text, ENT_QUOTES); }
function __($text, $domain = 'default') { return $text; }
function shortcode_atts($pairs, $atts, $shortcode = '') { return array_merge($pairs, array_intersect_key((array) $atts, $pairs)); }
function add_settings_error($setting, $code, $message) { WP::$errors[] = $message; }
function get_block_wrapper_attributes() { return 'class="wp-block-framework-artifact"'; }
/**
 * wptexturize's handling of no_texturize_tags (wp-includes/formatting.php), with only its
 * dash replacements: text inside a listed element is skipped, and tags are never changed.
 */
function wptexturize($text)
{
    $skip = apply_filters('no_texturize_tags', ['pre', 'code', 'kbd', 'style', 'script', 'tt']);
    $stack = [];
    $parts = preg_split('/(<[^>]*>)/', $text, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY);
    foreach ($parts as &$part) {
        if ($part[0] === '<') {
            $closing = ($part[1] ?? '') === '/';
            $tag = strtolower((string) preg_replace('#^</?([^\s>/]+).*$#s', '$1', $part));
            if (in_array($tag, $skip, true)) {
                if (! $closing) {
                    $stack[] = $tag;
                } elseif (end($stack) === $tag) {
                    array_pop($stack);
                }
            }
        } elseif ($stack === []) {
            $part = str_replace([' -- ', '--'], [' &#8212; ', '&#8211;'], $part);
        }
    }

    return implode('', $parts);
}
/**
 * smilies_init's pattern (wp-includes/functions.php) for a few of core's smilies: a smiley
 * between whitespace or the ends of a text run.
 */
$GLOBALS['wp_smiliessearch'] = (static function (): string {
    $smilies = [':mrgreen:', ':-)', '8-)', ':)', '8)', ':?', ';)'];
    rsort($smilies);
    $spaces = '[\r\n\t ]|\xC2\xA0|&nbsp;';
    $byFirst = [];
    foreach ($smilies as $smiley) {
        $byFirst[$smiley[0]][] = preg_quote(substr($smiley, 1), '/');
    }
    $groups = [];
    foreach ($byFirst as $first => $rests) {
        $groups[] = '(?<=' . $spaces . '|^)' . preg_quote((string) $first, '/') . '(?:' . implode('|', $rests) . ')(?=' . $spaces . '|$)';
    }

    return '/' . implode('|', $groups) . '/m';
})();
/**
 * convert_smilies (wp-includes/formatting.php): text outside tags and outside its fixed
 * list of elements becomes smiley images (or emoji, in core).
 */
function convert_smilies($text)
{
    global $wp_smiliessearch;
    if (! get_option('use_smilies') || empty($wp_smiliessearch)) {
        return $text;
    }
    $output = '';
    $ignore = '';
    foreach (preg_split('/(<[^>]*>)/U', $text, -1, PREG_SPLIT_DELIM_CAPTURE) as $content) {
        if ($ignore === '' && preg_match('/^<(code|pre|style|script|textarea)[^>]*>/', $content, $m)) {
            $ignore = $m[1];
        }
        if ($ignore === '' && strlen($content) > 0 && $content[0] !== '<') {
            $content = preg_replace_callback($wp_smiliessearch, fn ($m) => '<img class="wp-smiley" alt="' . trim($m[0]) . '" />', $content);
        }
        if ($ignore !== '' && $content === '</' . $ignore . '>') {
            $ignore = '';
        }
        $output .= $content;
    }

    return $output;
}
function wp_schedule_single_event($time, $hook, $args = []) { WP::$scheduled[] = [$hook, $args]; return true; }

require dirname(__DIR__, 3) . '/testing/FixtureServer.php';
require dirname(__DIR__, 2) . '/includes/class-plugin.php';
require dirname(__DIR__, 2) . '/includes/class-live.php';
require dirname(__DIR__, 2) . '/includes/class-stored.php';
require dirname(__DIR__, 2) . '/includes/class-settings.php';
