import { afterEach, describe, expect, it, vi } from 'vitest';
import vegaEmbed from 'vega-embed';
import { darkGrey, darkLiteralColors, greyLevel } from '../src/chart-colors.js';
import { chartOptions, chartTheme, configure, mount, responsiveSpec, themedSpec } from '../src/browser.js';

afterEach(() => {
    configure({ vegaEmbed: null });
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-theme');
});

const FG = 'rgba(230, 230, 230, 1)';

describe('grey levels', () => {
    it('reads hex, rgb(), hsl(), and CSS names', () => {
        expect(greyLevel('#E5E5E5')).toEqual({ level: 229, alpha: 1 });
        expect(greyLevel('#000')).toEqual({ level: 0, alpha: 1 });
        expect(greyLevel('#0008')).toEqual({ level: 0, alpha: 136 / 255 });
        expect(greyLevel('#7f7f7f80')).toEqual({ level: 127, alpha: 128 / 255 });
        expect(greyLevel('rgb(229, 229, 229)')).toEqual({ level: 229, alpha: 1 });
        expect(greyLevel('rgba(0, 0, 0, 0.5)')).toEqual({ level: 0, alpha: 0.5 });
        expect(greyLevel('rgb(0 0 0 / 50%)')).toEqual({ level: 0, alpha: 0.5 });
        expect(greyLevel('rgb(100%, 100%, 100%)')).toEqual({ level: 255, alpha: 1 });
        expect(greyLevel('hsl(0, 0%, 50%)')).toEqual({ level: 127.5, alpha: 1 });
        expect(greyLevel('Black')).toEqual({ level: 0, alpha: 1 });
        expect(greyLevel('lightgrey')).toEqual({ level: 211, alpha: 1 });
        expect(greyLevel('white')).toEqual({ level: 255, alpha: 1 });
    });

    it('rejects colors with a hue and anything else', () => {
        for (const value of ['#3366FF', '#E5E5E6', 'rgb(1, 2, 3)', 'hsl(200, 50%, 50%)', 'steelblue', 'transparent', 'none', '', 'url(#a)', null, 3]) {
            expect(greyLevel(value)).toBeNull();
        }
    });
});

describe('dark greys', () => {
    it('keeps the light-page contrast in the foreground color', () => {
        expect(darkGrey('#E5E5E5', FG)).toBe('rgba(230, 230, 230, 0.102)');
        expect(darkGrey('black', FG)).toBe('rgba(230, 230, 230, 1)');
        expect(darkGrey('#FFFFFF', FG)).toBe('rgba(230, 230, 230, 0)');
        expect(darkGrey('rgba(0, 0, 0, 0.5)', FG)).toBe('rgba(230, 230, 230, 0.5)');
        expect(darkGrey('#000', [10, 20, 30, 0.8])).toBe('rgba(10, 20, 30, 0.8)');
        expect(darkGrey('#000', '#e4e4e7')).toBe('rgba(228, 228, 231, 1)');
    });

    it('leaves other colors as they are', () => {
        expect(darkGrey('#3366FF', FG)).toBe('#3366FF');
        expect(darkGrey('steelblue', FG)).toBe('steelblue');
        expect(darkGrey('black', 'not a color')).toBe('black');
    });
});

describe('dark literal colors', () => {
    const band = { mark: { type: 'rect', fill: '#E5E5E5' }, encoding: { y: { field: 'lo', type: 'quantitative' } } };
    const lines = { mark: { type: 'line', opacity: 0.3 }, encoding: { color: { field: 'g', type: 'nominal', scale: { range: ['#000000', '#888888'] } } } };

    it('maps marks in layers inside a facet inside a concat', () => {
        const spec = { vconcat: [{ facet: { field: 'set', type: 'nominal' }, spec: { layer: [band, lines] } }], data: { values: [{ fill: '#000000' }] } };
        const out = darkLiteralColors(spec, FG);
        expect(out.vconcat[0].spec.layer[0].mark.fill).toBe('rgba(230, 230, 230, 0.102)');
        expect(out.vconcat[0].spec.layer[1]).toEqual(lines);
        expect(out.data).toEqual(spec.data);
        expect(spec.vconcat[0].spec.layer[0].mark.fill).toBe('#E5E5E5');
    });

    it('maps value encodings and conditions, not scales or data fields', () => {
        const spec = {
            mark: 'text',
            encoding: {
                color: { value: 'black', condition: { param: 'p', value: '#FFFFFF' } },
                stroke: { field: 's', type: 'nominal', condition: [{ test: 'datum.x', value: 'grey' }] },
                fill: { datum: '#000000' },
                text: { value: '#000000' },
            },
        };
        const out = darkLiteralColors(spec, FG);
        expect(out.encoding.color).toEqual({ value: 'rgba(230, 230, 230, 1)', condition: { param: 'p', value: 'rgba(230, 230, 230, 0)' } });
        expect(out.encoding.stroke.condition[0].value).toBe('rgba(230, 230, 230, 0.498)');
        expect(out.encoding.fill).toEqual({ datum: '#000000' });
        expect(out.encoding.text).toEqual({ value: '#000000' });
    });

    it('maps the parts of composite marks and keeps colors with a hue', () => {
        const spec = { mark: { type: 'boxplot', color: '#3366FF', median: { color: 'black' }, outliers: { stroke: 'gray' } } };
        const out = darkLiteralColors(spec, FG);
        expect(out.mark.color).toBe('#3366FF');
        expect(out.mark.median.color).toBe('rgba(230, 230, 230, 1)');
        expect(out.mark.outliers.stroke).toBe('rgba(230, 230, 230, 0.498)');
    });

    it("maps config mark defaults and styles unless told the config has its own dark theme", () => {
        const spec = { mark: 'rect', config: { style: { 'phiz-band': { color: '#999999', opacity: 0.4 } }, rule: { color: '#000000' }, range: { category: ['#000000'] }, axis: { gridColor: '#DDDDDD' } } };
        const out = darkLiteralColors(spec, FG);
        expect(out.config.style['phiz-band']).toEqual({ color: 'rgba(230, 230, 230, 0.4)', opacity: 0.4 });
        expect(out.config.rule.color).toBe('rgba(230, 230, 230, 1)');
        expect(out.config.range).toEqual(spec.config.range);
        expect(out.config.axis).toEqual(spec.config.axis);
        expect(darkLiteralColors(spec, FG, { config: false }).config).toEqual(spec.config);
    });

    it('skips selection marks and transforms', () => {
        const spec = { mark: 'point', params: [{ name: 'b', select: { type: 'interval', mark: { fill: '#333333' } } }], transform: [{ calculate: "'#000000'", as: 'c' }] };
        expect(darkLiteralColors(spec, FG)).toEqual(spec);
    });
});

describe('drawn charts', () => {
    const page = (theme) => {
        const host = document.createElement('div');
        host.setAttribute('data-theme', theme);
        host.style.color = 'rgb(230, 230, 230)';
        document.body.append(host);
        host.innerHTML = '<figure class="fw-embed"><div class="fw-embed__chart"><div></div></div></figure>';
        return host.querySelector('.fw-embed__chart > div');
    };
    const spec = {
        $schema: 'https://vega.github.io/schema/vega-lite/v6.json', width: 200, height: 100,
        data: { values: [{ x: 1, y: 1 }, { x: 2, y: 3 }] },
        layer: [
            { mark: { type: 'rect', fill: '#E5E5E5' }, encoding: { y: { datum: 0, type: 'quantitative' }, y2: { datum: 2 } } },
            { mark: { type: 'line', color: '#3366FF' }, encoding: { x: { field: 'x', type: 'quantitative' }, y: { field: 'y', type: 'quantitative' } } },
        ],
    };

    it('draws a grey band as a faint band in the text color on a dark page, and as published on a light one', async () => {
        const dark = page('dark');
        const theme = chartTheme(dark);
        const { view } = await vegaEmbed(dark, themedSpec(spec, theme), chartOptions(dark, theme));
        const svg = await view.toSVG();
        expect(svg).toContain('fill="rgba(230, 230, 230, 0.102)"');
        expect(svg).toContain('stroke="#3366FF"');
        view.finalize();

        const light = page('light');
        expect(themedSpec(spec, chartTheme(light))).toEqual(responsiveSpec(spec));
        const drawn = await vegaEmbed(light, themedSpec(spec, chartTheme(light)), chartOptions(light));
        expect(await drawn.view.toSVG()).toContain('fill="#E5E5E5"');
        drawn.view.finalize();
    });

    it('draws the mapped spec again when the page turns dark', async () => {
        const fills = [];
        configure({ vegaEmbed: vi.fn(async (el, drawnSpec) => { fills.push(drawnSpec.layer[0].mark.fill); return { finalize() {} }; }) });
        const host = document.createElement('div');
        host.style.color = 'rgb(230, 230, 230)';
        document.body.append(host);
        mount(host, { schema: 'framework.embed/v1', key: 'c', version: 1, kind: 'vega-lite', title: 'Chart', alt: 'A chart.', url: 'https://framework.pub/d/c/versions/1', spec }, { lazy: false });
        await vi.waitFor(() => expect(fills).toEqual(['#E5E5E5']));
        document.documentElement.setAttribute('data-theme', 'dark');
        await vi.waitFor(() => expect(fills).toEqual(['#E5E5E5', 'rgba(230, 230, 230, 0.102)']));
    });
});
