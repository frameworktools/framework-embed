import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chartOptions, chartTheme, configure, defineElement, enhanceCharts, enhanceImages, enhanceThemes, enhanceTrees, mount, prefersDark, responsiveSpec, textTooltip } from '../src/browser.js';
import { render } from '../src/render.js';

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '../../spec/fixtures');
const load = (name) => JSON.parse(readFileSync(join(fixtures, name + '.json'), 'utf8'));

afterEach(() => { configure({ hosts: ['framework.pub'], vegaEmbed: null }); vi.unstubAllGlobals(); document.body.innerHTML = ''; });

describe('mount and charts', () => {
    it('mounts a document and draws its chart with vega-embed', async () => {
        const vegaEmbed = vi.fn(async (el) => { el.innerHTML = '<svg></svg>'; });
        configure({ vegaEmbed });
        const host = document.createElement('div');
        document.body.append(host);
        mount(host, load('python-altair'), { lazy: false });
        await vi.waitFor(() => expect(host.querySelector('[data-fw-embed-chart]').dataset.fwEmbedChartState).toBe('ready'));
        const [, spec, options] = vegaEmbed.mock.calls[0];
        expect(spec).toEqual(responsiveSpec(load('python-altair').spec));
        expect(spec).toMatchObject({ width: 'container', autosize: { type: 'fit', contains: 'padding' } });
        expect(options).toMatchObject({ actions: false, renderer: 'svg' });
        expect(host.querySelector('.fw-embed__fallback').classList.contains('fw-embed__sr-only')).toBe(true);
    });

    it('keeps the fallback link when vega fails', async () => {
        configure({ vegaEmbed: vi.fn(async () => { throw new Error('nope'); }) });
        const host = document.createElement('div');
        mount(host, load('python-altair'), { lazy: false });
        await vi.waitFor(() => expect(host.querySelector('[data-fw-embed-chart]').dataset.fwEmbedChartState).toBe('error'));
        expect(host.querySelector('.fw-embed__fallback a').getAttribute('href')).toBe(load('python-altair').url);
        expect(host.querySelector('.fw-embed__chart-view')).toBeNull();
    });

    it('passes the dark theme under a dark ancestor', async () => {
        const vegaEmbed = vi.fn(async () => {});
        configure({ vegaEmbed });
        const page = document.createElement('div');
        page.dataset.theme = 'dark';
        const host = document.createElement('div');
        page.append(host);
        expect(prefersDark(host)).toBe(true);
        mount(host, load('python-altair'), { lazy: false });
        await vi.waitFor(() => expect(vegaEmbed).toHaveBeenCalled());
        expect(vegaEmbed.mock.calls[0][2].theme).toBe('dark');
        expect(enhanceCharts(host)).toBe(0);
    });
});

describe('<framework-artifact>', () => {
    it('renders in light DOM from an allowed src', async () => {
        const fetch = vi.fn(async () => ({ status: 200, ok: true, json: async () => load('r-glm-logit') }));
        vi.stubGlobal('fetch', fetch);
        defineElement();
        const el = document.createElement('framework-artifact');
        el.innerHTML = '<a href="https://framework.pub/d/rglmlogit0000000">Transmission model</a>';
        el.setAttribute('src', 'https://framework.pub/d/rglmlogit0000000');
        document.body.append(el);
        await vi.waitFor(() => expect(el.getAttribute('data-fw-embed-state')).toBe('ready'));
        expect(el.shadowRoot).toBeNull();
        expect(el.querySelector('figure.fw-embed--model')).not.toBeNull();
    });

    it('renders a stored document from inline JSON without fetching', async () => {
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);
        defineElement();
        const el = document.createElement('framework-artifact');
        el.setAttribute('src', 'https://framework.pub/d/rglmlogit0000000');
        const script = document.createElement('script');
        script.type = 'application/json';
        script.textContent = JSON.stringify(load('r-glm-logit'));
        el.append(script);
        document.body.append(el);
        await vi.waitFor(() => expect(el.getAttribute('data-fw-embed-state')).toBe('ready'));
        expect(fetch).not.toHaveBeenCalled();
        expect(el.innerHTML.replace(' data-fw-embed-theme="light"', '')).toBe(readFileSync(join(fixtures, 'r-glm-logit.html'), 'utf8'));
        document.body.append(el);
        expect(el.getAttribute('data-fw-embed-state')).toBe('ready');
    });

    it('ignores inline JSON that is not an embed document', async () => {
        const fetch = vi.fn(async () => ({ status: 404, ok: false, json: async () => ({}) }));
        vi.stubGlobal('fetch', fetch);
        defineElement();
        const el = document.createElement('framework-artifact');
        el.setAttribute('src', 'https://framework.pub/d/abc');
        el.innerHTML = '<script type="application/json">{"schema":"other","kind":"page"}</script>';
        document.body.append(el);
        await vi.waitFor(() => expect(el.getAttribute('data-fw-embed-state')).toBe('gone'));
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('keeps its fallback for a host that is not allowed', async () => {
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);
        defineElement();
        const el = document.createElement('framework-artifact');
        el.innerHTML = '<a href="https://evil.com/d/x">fallback</a>';
        el.setAttribute('src', 'https://evil.com/d/x');
        document.body.append(el);
        await vi.waitFor(() => expect(el.getAttribute('data-fw-embed-state')).toBe('error'));
        expect(fetch).not.toHaveBeenCalled();
        expect(el.textContent).toBe('fallback');
    });
});

describe('<framework-artifact> lifecycle', () => {
    const stored = () => {
        const script = document.createElement('script');
        script.type = 'application/json';
        script.textContent = JSON.stringify(load('r-glm-logit'));
        return script;
    };

    it('waits for its stored document while the page is still loading', async () => {
        const fetch = vi.fn(async () => ({ status: 200, ok: true, json: async () => load('r-glm-logit') }));
        vi.stubGlobal('fetch', fetch);
        defineElement();
        const readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
        // The parser connects the element before it parses the child script
        const el = document.createElement('framework-artifact');
        el.setAttribute('src', 'https://framework.pub/d/rglmlogit0000000');
        document.body.append(el);
        el.append(stored());
        readyState.mockReturnValue('interactive');
        document.dispatchEvent(new Event('DOMContentLoaded'));
        await vi.waitFor(() => expect(el.getAttribute('data-fw-embed-state')).toBe('ready'));
        expect(fetch).not.toHaveBeenCalled();
        readyState.mockRestore();
    });

    it('loads a src set after insertion', async () => {
        const fetch = vi.fn(async () => ({ status: 200, ok: true, json: async () => load('r-glm-logit') }));
        vi.stubGlobal('fetch', fetch);
        defineElement();
        const el = document.createElement('framework-artifact');
        document.body.append(el);
        expect(el.hasAttribute('data-fw-embed-state')).toBe(false);
        el.setAttribute('src', 'https://framework.pub/d/rglmlogit0000000');
        await vi.waitFor(() => expect(el.getAttribute('data-fw-embed-state')).toBe('ready'));
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('loads once on upgrade', async () => {
        const fetch = vi.fn(async () => ({ status: 200, ok: true, json: async () => load('r-glm-logit') }));
        vi.stubGlobal('fetch', fetch);
        document.body.innerHTML = '<fw-upgrade-test src="https://framework.pub/d/rglmlogit0000000"></fw-upgrade-test>';
        defineElement('fw-upgrade-test');
        const el = document.body.firstElementChild;
        await vi.waitFor(() => expect(el.getAttribute('data-fw-embed-state')).toBe('ready'));
        expect(fetch).toHaveBeenCalledTimes(1);
    });
});

describe('page theme', () => {
    const osDark = () => vi.stubGlobal('matchMedia', (query) => ({ matches: query.includes('dark'), addEventListener() {} }));

    it('stamps a light page light when the operating system is dark', () => {
        osDark();
        const page = document.createElement('div');
        page.style.backgroundColor = 'rgb(255, 255, 255)';
        page.innerHTML = render(load('r-glm-logit'));
        document.body.append(page);
        expect(enhanceThemes(page)).toBe(1);
        expect(page.querySelector('.fw-embed').getAttribute('data-fw-embed-theme')).toBe('light');
    });

    it('follows a dark page and its toggle', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        mount(host, load('r-dag'));
        const figure = host.querySelector('.fw-embed');
        expect(figure.getAttribute('data-fw-embed-theme')).toBe('light');
        document.documentElement.classList.add('dark');
        await vi.waitFor(() => expect(figure.getAttribute('data-fw-embed-theme')).toBe('dark'));
        document.documentElement.classList.remove('dark');
        await vi.waitFor(() => expect(figure.getAttribute('data-fw-embed-theme')).toBe('light'));
    });

    it('keys every dark color on the stamped theme', () => {
        const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../css/framework-embed.css'), 'utf8');
        const properties = (block) => [...block.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]).sort();
        const media = [...css.matchAll(/@media \(prefers-color-scheme: dark\) \{([\s\S]*?)\n\}/g)].flatMap((m) => properties(m[1]));
        expect(media.length).toBeGreaterThan(10);
        for (const theme of ['light', 'dark']) {
            const stamped = [...css.matchAll(new RegExp(`:where\\(\\.fw-embed\\[data-fw-embed-theme="${theme}"\\]\\) \\{([^}]*)\\}`, 'g'))].flatMap((m) => properties(m[1]));
            expect(stamped).toEqual(media);
        }
    });
});

describe('chart tooltips', () => {
    it('keeps one tooltip per chart across redraws', () => {
        const container = document.createElement('div');
        document.body.append(container);
        for (let i = 0; i < 3; i++) chartOptions(container).tooltip(null, { clientX: 10, clientY: 10 }, null, { a: i });
        expect(document.querySelectorAll('.fw-embed__tooltip')).toHaveLength(1);
        expect(document.querySelector('.fw-embed__tooltip').textContent).toBe('a: 2');
        document.querySelector('.fw-embed__tooltip').remove();
    });

    it('stays inside the viewport', () => {
        const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 200, height: 60, top: 0, left: 0, right: 200, bottom: 60 });
        const width = document.documentElement.clientWidth || window.innerWidth;
        const height = document.documentElement.clientHeight || window.innerHeight;
        const show = textTooltip();
        show(null, { clientX: width - 5, clientY: height - 5 }, null, 'text');
        const tip = document.querySelector('.fw-embed__tooltip');
        expect(parseFloat(tip.style.left) + 200).toBeLessThanOrEqual(width - 8);
        expect(parseFloat(tip.style.top) + 60).toBeLessThanOrEqual(height - 8);
        expect(parseFloat(tip.style.left)).toBeGreaterThanOrEqual(8);
        rect.mockRestore();
        tip.remove();
    });
});

describe('long trees', () => {
    it('clips a long tree and toggles it with its button', () => {
        const host = document.createElement('div');
        document.body.append(host);
        mount(host, load('tree-long'), { lazy: false });
        const tree = host.querySelector('.fw-embed__tree');
        const button = host.querySelector('.fw-embed__more');
        expect(tree.classList.contains('fw-embed__tree--clipped')).toBe(true);
        expect(button.hidden).toBe(false);
        expect(button.parentElement.classList.contains('fw-embed__tree-panel')).toBe(true);
        button.click();
        expect(tree.classList.contains('fw-embed__tree--clipped')).toBe(false);
        expect([button.textContent, button.getAttribute('aria-expanded')]).toEqual(['Show less', 'true']);
        button.click();
        expect(tree.classList.contains('fw-embed__tree--clipped')).toBe(true);
        expect([button.textContent, button.getAttribute('aria-expanded')]).toEqual(['Show more', 'false']);
        // Enhancing again wires nothing twice
        enhanceTrees(host);
        button.click();
        expect(button.textContent).toBe('Show less');
    });

    it('leaves a short tree and a whole tree alone', () => {
        for (const name of ['r-tree', 'tree-long-full']) {
            const host = document.createElement('div');
            mount(host, load(name), { lazy: false });
            expect(host.querySelector('.fw-embed__tree--clipped')).toBeNull();
            expect(host.querySelector('.fw-embed__more')).toBeNull();
        }
    });
});

describe('snippet output toggle', () => {
    it('shows hidden output on click and hides it again', () => {
        const host = document.createElement('div');
        document.body.append(host);
        mount(host, load('snippet-output-hidden'), { lazy: false });
        const button = host.querySelector('[data-fw-output]');
        const blocks = [...host.querySelectorAll('.fw-embed__block')];
        expect(button.hidden).toBe(false);
        expect(button.textContent).toBe('Show output');
        expect(blocks.every((block) => block.hidden)).toBe(true);
        button.click();
        expect(button.textContent).toBe('Hide output');
        expect(blocks.some((block) => block.hidden)).toBe(false);
        button.click();
        expect(blocks.every((block) => block.hidden)).toBe(true);
    });

    it('starts with output shown when the snippet does not hide it', () => {
        const host = document.createElement('div');
        mount(host, load('python-snippet'), { lazy: false });
        expect(host.querySelector('[data-fw-output]').textContent).toBe('Hide output');
    });
});

describe('figures with light and dark copies', () => {
    const themed = load('r-ggplot-themed');
    const source = (host) => host.querySelector('picture[data-fw-embed-themed] > source');
    const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 50));

    it('shows the light copy on pages without the script', () => {
        const host = document.createElement('div');
        host.innerHTML = render(themed);
        expect(source(host).getAttribute('media')).toBe('not all');
        expect(source(host).getAttribute('srcset')).toBe(themed.image.dark_url);
        expect(host.querySelector('img').getAttribute('src')).toBe(themed.image.light_url);
        expect(host.querySelector('.fw-embed__media--themed')).not.toBeNull();
    });

    it("follows the page's theme marker and its toggle", async () => {
        document.documentElement.classList.remove('dark');
        const host = document.createElement('div');
        document.body.append(host);
        mount(host, themed);
        expect(source(host).media).toBe('not all');

        document.documentElement.classList.add('dark');
        await vi.waitFor(() => expect(source(host).media).toBe('screen'));
        document.documentElement.classList.remove('dark');
        await vi.waitFor(() => expect(source(host).media).toBe('not all'));
    });

    it('reads a dark page background', () => {
        const page = document.createElement('div');
        page.style.backgroundColor = 'rgb(43, 32, 25)';
        page.innerHTML = render(themed);
        document.body.append(page);
        expect(enhanceImages(page)).toBe(1);
        // Screens only: print keeps the light copy
        expect(source(page).media).toBe('screen');
    });

    it('enhances server-rendered markup and forgets removed figures', async () => {
        document.body.innerHTML = render(themed);
        expect(enhanceImages(document)).toBe(1);
        document.body.innerHTML = '';
        document.documentElement.dataset.theme = 'dark';
        await nextFrame();
        delete document.documentElement.dataset.theme;
        expect(enhanceImages(document)).toBe(0);
    });

    it('renders a plain image when either copy is missing or unsafe', () => {
        for (const image of [
            { ...themed.image, dark_url: undefined },
            { ...themed.image, light_url: null },
            { ...themed.image, dark_url: 'javascript:alert(1)' },
            { ...themed.image, dark_url: 'https://framework.pub/dark.svg,' },
        ]) {
            const html = render({ ...themed, image });
            expect(html).not.toContain('<picture');
            expect(html).toContain(`src="${themed.image.url}"`);
        }
    });

    it("a live chart's fallback image uses the copies", () => {
        const chart = load('r-ggplot-vega');
        const html = render({ ...chart, image: { ...chart.image, light_url: 'https://framework.pub/l.svg', dark_url: 'https://framework.pub/d.svg' } });
        expect(html).toContain('<source srcset="https://framework.pub/d.svg" media="not all"><img class="fw-embed__img fw-embed__img--vector" src="https://framework.pub/l.svg"');
    });
});

describe('replacing artifacts', () => {
    const success = (name) => ({ ok: true, status: 200, json: async () => load(name) });

    async function first(fetch) {
        vi.stubGlobal('fetch', fetch);
        defineElement();
        const element = document.createElement('framework-artifact');
        element.textContent = 'Original fallback';
        element.setAttribute('src', 'https://framework.pub/d/first');
        document.body.append(element);
        await vi.waitFor(() => expect(element.dataset.fwEmbedState).toBe('ready'));
        return element;
    }

    it.each([[410, 'gone'], [500, 'error']])('restores fallback on %i', async (status, expected) => {
        const element = await first(vi.fn().mockResolvedValueOnce(success('minimal-model')).mockResolvedValue({ status }));
        element.setAttribute('src', 'https://framework.pub/d/second');
        expect(element.textContent).toBe('Original fallback');
        await vi.waitFor(() => expect(element.dataset.fwEmbedState).toBe(expected));
        expect(element.textContent).toBe('Original fallback');
    });

    it('loads a new detached source and clears the figure when src is removed', async () => {
        const fetch = vi.fn().mockResolvedValueOnce(success('minimal-model')).mockResolvedValue(success('r-ggplot'));
        const element = await first(fetch);
        element.remove();
        element.setAttribute('src', 'https://framework.pub/d/second');
        document.body.append(element);
        await vi.waitFor(() => expect(element.querySelector('img')).not.toBeNull());
        expect(fetch).toHaveBeenCalledTimes(2);
        element.removeAttribute('src');
        expect(element.textContent).toBe('Original fallback');
        expect(element.dataset.fwEmbedState).toBeUndefined();
    });

    it('ignores a late result even if the transport ignores cancellation', async () => {
        let finish;
        const fetch = vi.fn().mockResolvedValueOnce(success('minimal-model'))
            .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
            .mockResolvedValue({ status: 404 });
        const element = await first(fetch);
        element.setAttribute('src', 'https://framework.pub/d/second');
        element.setAttribute('src', 'https://framework.pub/d/third');
        await vi.waitFor(() => expect(element.dataset.fwEmbedState).toBe('gone'));
        finish(success('r-ggplot'));
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(element.textContent).toBe('Original fallback');
    });

    it('finalizes once on replacement and permanent removal, but not a move', async () => {
        const finalize = vi.fn();
        configure({ vegaEmbed: async () => ({ finalize }) });
        const host = document.createElement('div');
        document.body.append(host);
        for (let i = 0; i < 2; ++i) {
            mount(host, load('python-altair'), { lazy: false });
            await vi.waitFor(() => expect(host.querySelector('[data-fw-embed-chart-state="ready"]')).not.toBeNull());
            document.body.append(host);
            await new Promise((resolve) => setTimeout(resolve, 5));
            expect(finalize).toHaveBeenCalledTimes(i);
        }
        host.remove();
        await vi.waitFor(() => expect(finalize).toHaveBeenCalledTimes(2));
    });

    it('retires a pending chart even if the view resolves after replacement', async () => {
        let finish;
        const finalize = vi.fn();
        configure({ vegaEmbed: () => new Promise((resolve) => { finish = resolve; }) });
        const host = document.createElement('div');
        mount(host, load('python-altair'), { lazy: false });
        await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
        mount(host, load('minimal-model'));
        finish({ finalize });
        await vi.waitFor(() => expect(finalize).toHaveBeenCalledTimes(1));
        expect(host.querySelector('.fw-embed__chart-view')).toBeNull();
    });
});
