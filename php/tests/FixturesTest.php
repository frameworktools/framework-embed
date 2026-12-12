<?php

declare(strict_types=1);

namespace Framework\Embed\Tests;

use Framework\Embed\Document;
use Framework\Embed\Format;
use Framework\Embed\Renderer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class FixturesTest extends TestCase
{
    public const SPEC = __DIR__ . '/../../spec';

    public function test_shortest_decimals_at_binary_boundaries(): void
    {
        $this->assertSame('5.960464477539063e-8', Format::jsNumber(2 ** -24));
        $this->assertSame('5.684341886080802e-14', Format::jsNumber(2 ** -44));
        $this->assertSame('6.189700196426902e+26', Format::jsNumber(2 ** 89));
    }

    public static function fixtures(): array
    {
        $cases = [];
        foreach (glob(self::SPEC . '/fixtures/*.json') as $file) {
            $cases[basename($file, '.json')] = [basename($file, '.json')];
        }
        ksort($cases);

        return $cases;
    }

    #[DataProvider('fixtures')]
    public function test_fixture_renders_the_expected_html(string $name): void
    {
        $json = file_get_contents(self::SPEC . "/fixtures/{$name}.json");
        $expected = file_get_contents(self::SPEC . "/fixtures/{$name}.html");
        $this->assertSame($expected, Renderer::renderJson($json));
    }

    #[DataProvider('fixtures')]
    public function test_fixture_renders_the_same_from_objects(string $name): void
    {
        $json = file_get_contents(self::SPEC . "/fixtures/{$name}.json");
        $expected = file_get_contents(self::SPEC . "/fixtures/{$name}.html");
        $this->assertSame($expected, Renderer::render(json_decode($json, false)));
    }

    public function test_a_long_slice_is_cut_to_both_ends_as_framework_cloud_cuts_it(): void
    {
        $this->assertSame([15, 10], Renderer::cutCounts(30, 10, 25));
        $this->assertSame([5, 20], Renderer::cutCounts(5, 40, 25));
        $this->assertSame([13, 12], Renderer::cutCounts(20, 20, 25));
        $this->assertSame([25, 0], Renderer::cutCounts(30, 0, 25));
        $this->assertSame([0, 25], Renderer::cutCounts(0, 30, 25));
        $this->assertSame([3, 3], Renderer::cutCounts(3, 3, 25));

        $full = json_decode(file_get_contents(self::SPEC . '/fixtures/table-slice-long.json'), true);
        $trimmed = $full;
        $rows = $full['data']['tables'][0]['rows'];
        $trimmed['data']['tables'][0]['rows'] = [...array_slice($rows, 0, 13), ...array_slice($rows, -12)];
        $trimmed['data']['tables'][0]['slice'] = ['first' => 13, 'last' => 12];
        $html = Renderer::renderJson(json_encode($full));
        $this->assertSame($html, Renderer::renderJson(json_encode($trimmed)));
        $this->assertStringContainsString('Showing the first <span class="fw-embed__num">13</span> and last <span class="fw-embed__num">12</span> of <span class="fw-embed__num">100</span> rows.', $html);
        $this->assertStringContainsString('<td class="fw-embed__num">100</td>', $html);
        $this->assertStringNotContainsString('<td class="fw-embed__num">88</td>', $html);
    }

    public function test_number_formatting_matches_the_shared_cases(): void
    {
        $cases = json_decode(file_get_contents(self::SPEC . '/format-cases.json'), true);
        $this->assertGreaterThan(1300, count($cases));
        $failures = [];
        foreach ($cases as $case) {
            $actual = match ($case['format']) {
                'number' => Format::number($case['value']),
                'decimal' => Format::number($case['value'], true),
                'result' => Format::number($case['value'], false, Format::RESULT_PLACES),
                'result-decimal' => Format::number($case['value'], true, Format::RESULT_PLACES),
                'p' => Format::pValue($case['value']),
                'percent' => Format::percent($case['value']),
            };
            if ($actual !== $case['expected']) {
                $failures[] = [$case, $actual];
            }
        }
        $this->assertSame([], $failures);
    }

    public function test_model_names_match_the_shared_cases(): void
    {
        $cases = json_decode(file_get_contents(self::SPEC . '/model-names.json'), true);
        $this->assertGreaterThan(30, count($cases));
        foreach ($cases as $case) {
            $html = Renderer::render(['schema' => 'framework.embed/v1', 'kind' => 'model', 'url' => 'https://framework.pub/d/x',
                'data' => ['model' => $case['model'], 'tables' => [], 'metrics' => [['name' => 'nobs', 'value' => 1]]]]);
            $meta = preg_match('#<p class="fw-embed__meta">(.*?)</p>#', $html, $m) === 1 ? html_entity_decode(strip_tags($m[1]), ENT_QUOTES) : null;
            $this->assertSame($case['meta'], $meta, json_encode($case['model']));
        }
    }

    public function test_decode_rejects_other_documents(): void
    {
        $this->assertNull(Document::decode('{"schema":"framework.artifact/v1"}'));
        $this->assertNull(Document::decode('[1]'));
        $this->assertNull(Document::decode('not json'));
        $this->assertSame('', Renderer::renderJson('null'));
    }
}
