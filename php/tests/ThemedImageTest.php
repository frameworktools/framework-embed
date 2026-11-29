<?php

declare(strict_types=1);

namespace Framework\Embed\Tests;

use Framework\Embed\Renderer;
use PHPUnit\Framework\TestCase;

/** An SVG figure with light and dark display copies renders as <picture>. */
final class ThemedImageTest extends TestCase
{
    private static function themed(): array
    {
        return json_decode(file_get_contents(FixturesTest::SPEC . '/fixtures/r-ggplot-themed.json'), true);
    }

    public function test_the_dark_copy_is_a_prefers_color_scheme_source_over_the_light_copy(): void
    {
        $doc = self::themed();
        $html = Renderer::render($doc);

        $this->assertStringContainsString('<div class="fw-embed__media fw-embed__media--themed"><picture data-fw-embed-themed>', $html);
        $this->assertStringContainsString('<source srcset="' . $doc['image']['dark_url'] . '" media="(prefers-color-scheme: dark)">', $html);
        $this->assertStringContainsString('src="' . $doc['image']['light_url'] . '"', $html);
    }

    public function test_a_missing_or_unsafe_copy_renders_the_plain_image(): void
    {
        $doc = self::themed();
        foreach ([
            ['dark_url' => null], ['light_url' => null], ['dark_url' => 'javascript:alert(1)'],
            ['light_url' => 'https://framework.pub/l.svg" onerror="x'], ['dark_url' => 'https://framework.pub/dark.svg,'],
        ] as $change) {
            $html = Renderer::render(['image' => array_merge($doc['image'], $change)] + $doc);
            $this->assertStringNotContainsString('<picture', $html);
            $this->assertStringContainsString('src="' . $doc['image']['url'] . '"', $html);
        }
        $image = $doc['image'];
        unset($image['light_url'], $image['dark_url']);
        $this->assertStringNotContainsString('<picture', Renderer::render(['image' => $image] + $doc));
    }

    public function test_a_live_chart_s_fallback_image_uses_the_copies(): void
    {
        $chart = json_decode(file_get_contents(FixturesTest::SPEC . '/fixtures/r-ggplot-vega.json'), true);
        $chart['image'] += ['light_url' => 'https://framework.pub/l.svg', 'dark_url' => 'https://framework.pub/d.svg'];

        $this->assertStringContainsString('<source srcset="https://framework.pub/d.svg" media="(prefers-color-scheme: dark)"><img class="fw-embed__img fw-embed__img--vector" src="https://framework.pub/l.svg"', Renderer::render($chart));
    }
}
