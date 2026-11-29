import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIT, facetLayout, fitChart, fitPlan, fittedSpec, heightFor } from '../src/chart-fit.js';
import { configure, mount } from '../src/browser.js';

afterEach(() => {
    configure({ vegaEmbed: null });
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

const rows = [4, 6, 8, 4, 8].map((cyl, i) => ({ x: i, y: i * 2, cyl }));
const panelSpec = () => ({ width: 'container', layer: [{ mark: 'rect' }, { mark: 'line', encoding: { x: { field: 'x', type: 'quantitative' } } }] });

// The shape phiz compiles a ggplot facet_wrap(~cyl) with a caption to.
const phizFacet = () => ({
    $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
    title: 'Fuel economy by weight',
    vconcat: [{
        title: { text: 'Grey band: 15 to 25 mpg.', orient: 'bottom' },
        data: { values: rows },
        facet: { field: 'cyl', type: 'nominal', title: null },
        columns: 3,
        spec: panelSpec(),
    }],
});

describe('facet layout', () => {
    it('finds a wrapped facet inside a vconcat, with its panel count from the inline rows', () => {
        const spec = phizFacet();
        const layout = facetLayout(spec);
        expect(layout).toMatchObject({ wrap: true, columns: 3, count: 3, spacing: 20, encoded: false });
        expect(layout.view).toBe(spec.vconcat[0]);
        expect(layout.panel).toBe(spec.vconcat[0].spec);
    });

    it('reads top-level facets, hconcat wrappers, named datasets, spacing, and fewer values than columns', () => {
        const top = { data: { name: 'd' }, datasets: { d: rows }, facet: { field: 'cyl' }, columns: 4, spacing: 8, spec: { mark: 'point' } };
        expect(facetLayout(top)).toMatchObject({ columns: 3, count: 3, spacing: 8 });
        const wrapped = { hconcat: [{ mark: 'bar', width: 100 }, { data: { values: rows }, facet: { field: 'cyl' }, spec: { mark: 'point' } }] };
        expect(facetLayout(wrapped)).toMatchObject({ columns: 3, wrap: true });
        expect(facetLayout({ facet: { field: 'cyl' }, columns: 2, spacing: { column: 12 }, spec: { mark: 'point' } })).toMatchObject({ columns: 2, count: null, spacing: 12 });
    });

    it('reads facet and column encodings', () => {
        const wrap = { data: { values: rows }, mark: 'point', encoding: { facet: { field: 'cyl', columns: 2 } } };
        expect(facetLayout(wrap)).toMatchObject({ wrap: true, columns: 2, encoded: true });
        const grid = { data: { values: rows }, mark: 'point', encoding: { column: { field: 'cyl' }, row: { field: 'x' } } };
        expect(facetLayout(grid)).toMatchObject({ wrap: false, columns: 3, encoded: true });
        expect(facetLayout({ data: { values: rows }, mark: 'point', encoding: { row: { field: 'cyl' } } })).toMatchObject({ wrap: false, columns: 1 });
    });

    it('counts no panels from rows a transform may change, and falls back to the declared columns', () => {
        const spec = phizFacet();
        spec.vconcat[0].transform = [{ filter: 'datum.cyl > 4' }];
        expect(facetLayout(spec)).toMatchObject({ columns: 3, count: null });
    });

    it('leaves single views, set panel widths, repeats, several facets, Vega, and unknown sizes alone', () => {
        const sized = phizFacet();
        sized.vconcat[0].spec.width = 200;
        const unknownColumns = { facet: { field: 'cyl' }, spec: { mark: 'point' } };
        const unknownGrid = { mark: 'point', encoding: { column: { field: 'cyl' } } };
        const two = { vconcat: [phizFacet().vconcat[0], phizFacet().vconcat[0]] };
        for (const spec of [
            { mark: 'bar' }, { layer: [{ mark: 'line' }] }, sized, unknownColumns, unknownGrid, two,
            { repeat: ['a', 'b'], spec: { mark: 'point' } },
            { vconcat: [{ repeat: ['a'], spec: { mark: 'point' } }, phizFacet().vconcat[0]] },
            { $schema: 'https://vega.github.io/schema/vega/v5.json', marks: [] },
            null, 'facet',
        ]) {
            expect(facetLayout(spec)).toBeNull();
        }
    });
});

describe('fit plan', () => {
    const layout = () => facetLayout(phizFacet());

    it('shares the width evenly, after the axis and the spacing', () => {
        expect(fitPlan(layout(), 1068)).toEqual({ columns: 3, panel: Math.floor((1068 - 70 - 40) / 3), height: 287 });
        expect(fitPlan(layout(), 688)).toEqual({ columns: 3, panel: 192, height: 173 });
        expect(fitPlan(layout(), 688, 50).panel).toBe(Math.floor((688 - 50 - 40) / 3));
    });

    it('drops columns of a wrapped facet on a narrow container, down to one', () => {
        expect(fitPlan(layout(), 340).columns).toBe(2);
        expect(fitPlan(layout(), 200)).toEqual({ columns: 1, panel: 130, height: FIT.minHeight });
        const grid = facetLayout({ data: { values: rows }, mark: 'point', encoding: { column: { field: 'cyl' } } });
        expect(fitPlan(grid, 200)).toMatchObject({ columns: 3, panel: FIT.floor });
    });

    it('keeps panels near square, between the minimum and Vega-Lite\'s default height', () => {
        expect(heightFor(100)).toBe(FIT.minHeight);
        expect(heightFor(200)).toBe(180);
        expect(heightFor(1000)).toBe(FIT.maxHeight);
    });
});

describe('fitted spec', () => {
    it('sets the panel size and columns on a copy', () => {
        const spec = phizFacet();
        const before = JSON.stringify(spec);
        const out = fittedSpec(spec, facetLayout(spec), { columns: 2, panel: 150, height: 160 });
        expect(JSON.stringify(spec)).toBe(before);
        expect(out.vconcat[0]).toMatchObject({ columns: 2, spec: { width: 150, height: 160 } });
        expect(out.vconcat[0].spec.layer).toBe(spec.vconcat[0].spec.layer);
        expect(out.vconcat[0].data).toBe(spec.vconcat[0].data);
        expect(out.title).toBe(spec.title);
    });

    it('keeps a set height and sizes an encoded facet on its own view', () => {
        const spec = { data: { values: rows }, mark: 'point', height: 90, autosize: { type: 'fit' }, encoding: { facet: { field: 'cyl', columns: 3 } } };
        const out = fittedSpec(spec, facetLayout(spec), { columns: 1, panel: 150, height: 160 });
        expect(out).toMatchObject({ width: 150, height: 90, encoding: { facet: { columns: 1 } } });
        expect(out.autosize).toBeUndefined();
        expect(spec.encoding.facet.columns).toBe(3);
    });
});

// A stand-in for vega-embed that draws an svg as wide as Vega would lay the facet out with a given axis width.
function fakeEmbed(axis = 52) {
    const specs = [];
    const embed = vi.fn(async (element, spec) => {
        specs.push(spec);
        const facet = spec.vconcat?.[0] ?? spec;
        const columns = Math.min(facet.columns ?? 3, 3);
        const width = typeof facet.spec?.width === 'number' ? axis + columns * facet.spec.width + 20 * (columns - 1) : 2000;
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.getBoundingClientRect = () => ({ width, height: 300 });
        element.append(svg);
        return { view: { container: () => element }, finalize: vi.fn() };
    });
    return { embed, specs };
}

describe('fitChart', () => {
    it('measures the first drawing and corrects it to the container', async () => {
        const { embed, specs } = fakeEmbed(52);
        const element = document.createElement('div');
        const result = await fitChart(embed, element, phizFacet(), {}, 688);
        expect(specs).toHaveLength(2);
        expect(specs[0].vconcat[0].spec.width).toBe(192);
        expect(specs[1].vconcat[0].spec.width).toBe(Math.floor((688 - 52 - 40) / 3));
        expect(element.querySelectorAll('svg')).toHaveLength(1);
        expect(result.fitted).toEqual({ columns: 3, panel: 198, height: 178 });
    });

    it('draws once when the first drawing fits', async () => {
        const { embed, specs } = fakeEmbed(70);
        const result = await fitChart(embed, document.createElement('div'), phizFacet(), {}, 688);
        expect(specs).toHaveLength(1);
        expect(result.fitted.panel).toBe(192);
    });

    it('draws other specs, and facets without a width, unchanged', async () => {
        const { embed, specs } = fakeEmbed();
        const single = { mark: 'bar', width: 'container' };
        expect((await fitChart(embed, document.createElement('div'), single, {}, 600)).fitted).toBeUndefined();
        const facet = phizFacet();
        await fitChart(embed, document.createElement('div'), facet, {}, 0);
        expect(specs).toEqual([single, facet]);
    });

    it('falls back to the spec as given when a fitted drawing fails', async () => {
        const seen = [];
        const embed = vi.fn(async (element, spec) => {
            seen.push(spec);
            if (seen.length === 1) throw new Error('bad size');
            return { finalize() {} };
        });
        const spec = phizFacet();
        await fitChart(embed, document.createElement('div'), spec, {}, 688);
        expect(seen[1]).toBe(spec);
    });
});

describe('embedded charts', () => {
    it('fit a facet to the chart view\'s width', async () => {
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function () {
            return this.classList?.contains('fw-embed__chart-view') ? 688 : 0;
        });
        const { embed, specs } = fakeEmbed(70);
        configure({ vegaEmbed: embed });
        const host = document.createElement('div');
        document.body.append(host);
        mount(host, {
            schema: 'framework.embed/v1', key: 'facet0000000000', version: 1, latest_version: 1, kind: 'vega-lite', title: 'Facets',
            url: 'https://framework.pub/@ada/p/facets/versions/1', embed_url: 'https://framework.pub/api/embed/v1/artifacts/facet0000000000/versions/1',
            spec: phizFacet(),
        }, { lazy: false });
        const container = host.querySelector('[data-fw-embed-chart]');
        await vi.waitFor(() => expect(container.dataset.fwEmbedChartState).toBe('ready'));
        expect(specs[0].vconcat[0].spec).toMatchObject({ width: 192, height: 173 });
    });
});
