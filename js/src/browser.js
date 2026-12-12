// Browser pieces: fetching, mounting, charts, and the <framework-artifact> element.
import { render } from './render.js';
import { DEFAULT_HOSTS, embedRequestUrl } from './url.js';
import { darkLiteralColors } from './chart-colors.js';
import { fitChart } from './chart-fit.js';

// Exact versions, each published months before this package; vega-embed needs the vega and vega-lite globals.
export const DEFAULT_VEGA_SCRIPTS = Object.freeze([
    { src: 'https://cdn.jsdelivr.net/npm/vega@6.2.0/build/vega.min.js', integrity: 'sha384-0Wc8+KeboSkAq/fK81pd4uFbWKu4ouB+y4KWCYxlC69hRWol7vnc6zZSruXOtc0F' },
    { src: 'https://cdn.jsdelivr.net/npm/vega-lite@6.4.3/build/vega-lite.min.js', integrity: 'sha384-9/70gNCfOu6G7xXvkdreMfuqAEsoaGJVXV2BN/JLRXkSmcGvnMqtsRx8HZtUWAvI' },
    { src: 'https://cdn.jsdelivr.net/npm/vega-embed@7.1.0/build/vega-embed.min.js', integrity: 'sha384-giTAWqsEDsWuWzWKi6NCvjgwi160SClnTYYXWPLuy/DnaQTqmk4soinrpxcCS4dx' },
]);

const config = {
    hosts: [...DEFAULT_HOSTS],
    vegaScripts: [...DEFAULT_VEGA_SCRIPTS],
    vegaEmbed: null,
    vegaInterpreter: null,
    vegaOptions: {},
};

// Set allowed hosts, the vega script URLs (or a vegaEmbed function), and extra vega-embed options.
export function configure(options = {}) {
    if (Array.isArray(options.hosts)) config.hosts = [...options.hosts];
    if (Array.isArray(options.vegaScripts)) config.vegaScripts = options.vegaScripts.map((s) => (typeof s === 'string' ? { src: s } : s));
    if (typeof options.vegaEmbed === 'function' || options.vegaEmbed === null) config.vegaEmbed = options.vegaEmbed;
    if (typeof options.vegaInterpreter === 'object' || options.vegaInterpreter === null) config.vegaInterpreter = options.vegaInterpreter;
    if (options.vegaOptions && typeof options.vegaOptions === 'object') config.vegaOptions = { ...options.vegaOptions };
    return { ...config, hosts: [...config.hosts], vegaScripts: [...config.vegaScripts] };
}

export class EmbedError extends Error {
    constructor(code, message) {
        super(message);
        this.name = 'EmbedError';
        this.code = code;
    }
}

function isDocument(doc) {
    return doc?.schema === 'framework.embed/v1' && typeof doc.kind === 'string' && doc.kind.trim() !== ''
        && typeof doc.url === 'string' && doc.url.trim() !== '';
}

// The embed document for an artifact URL, or null when the server says it is gone (404 or 410).
export async function fetchEmbed(url, options = {}) {
    const hosts = options.hosts ?? config.hosts;
    const target = embedRequestUrl(url, hosts);
    if (target === null) throw new EmbedError('not_allowed', 'The URL is not a Framework artifact on an allowed host.');
    const request = options.fetch ?? globalThis.fetch;
    const response = await request(target, {
        method: 'GET', mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'strict-origin-when-cross-origin',
        headers: { Accept: 'application/json' }, signal: options.signal,
    });
    if (response.status === 404 || response.status === 410) return null;
    if (!response.ok) throw new EmbedError('http', `The embed request failed with status ${response.status}.`);
    const doc = await response.json();
    if (!isDocument(doc)) throw new EmbedError('invalid', 'The response is not a framework.embed/v1 document.');
    return doc;
}

// Render a document into an element and draw any chart in it.
export function mount(element, doc, options = {}) {
    const html = render(doc);
    teardown(element);
    element.innerHTML = html;
    enhanceCharts(element, options);
    enhanceTips(element);
    enhanceCopy(element);
    enhanceOutput(element);
    enhanceTrees(element);
    enhanceImages(element);
    enhanceScales(element);
    enhanceThemes(element);
    return element.firstElementChild;
}

// --- copy buttons ---
// A code snippet's copy button ships hidden, so server-rendered markup without this script shows
// no dead control. This shows it and copies the snippet's code blocks, joined, without the output.

export function enhanceCopy(root = document) {
    if (typeof document === 'undefined') return;
    for (const button of root.querySelectorAll('[data-fw-copy]:not([data-fw-copy-ready])')) {
        const snippet = button.closest('.fw-embed__snippet');
        if (!snippet) continue;
        button.setAttribute('data-fw-copy-ready', '');
        button.hidden = false;
        let timer = null;
        button.addEventListener('click', async () => {
            const code = [...snippet.querySelectorAll('.fw-embed__code')].map((pre) => pre.textContent).join('\n');
            try {
                await navigator.clipboard.writeText(code);
                button.textContent = 'Copied';
            } catch {
                button.textContent = 'Copy failed';
            }
            clearTimeout(timer);
            timer = setTimeout(() => { button.textContent = 'Copy'; }, 2000);
        });
    }
}

// --- output toggles ---
// A snippet's output toggle ships hidden too. Without this script, output that starts hidden stays hidden.

export function enhanceOutput(root = document) {
    if (typeof document === 'undefined') return;
    for (const button of root.querySelectorAll('[data-fw-output]:not([data-fw-output-ready])')) {
        const snippet = button.closest('.fw-embed__snippet');
        if (!snippet) continue;
        button.setAttribute('data-fw-output-ready', '');
        button.hidden = false;
        const blocks = [...snippet.querySelectorAll('.fw-embed__block')];
        const sync = () => {
            const shown = blocks.some((block) => !block.hidden);
            button.textContent = shown ? 'Hide output' : 'Show output';
        };
        sync();
        button.addEventListener('click', () => {
            const show = blocks.every((block) => block.hidden);
            for (const block of blocks) block.hidden = !show;
            sync();
        });
    }
}

// --- long trees ---
// A project structure with many rows starts clipped, with a button to show the rest. Both ship
// unclipped and hidden, so without this script the whole tree shows and no dead control appears.

export function enhanceTrees(root = document) {
    if (typeof document === 'undefined') return;
    for (const tree of root.querySelectorAll('.fw-embed__tree[data-fw-embed-clip]:not([data-fw-embed-clip-ready])')) {
        const button = tree.nextElementSibling;
        if (!button || !button.classList.contains('fw-embed__more')) continue;
        tree.setAttribute('data-fw-embed-clip-ready', '');
        tree.classList.add('fw-embed__tree--clipped');
        button.hidden = false;
        button.addEventListener('click', () => {
            const clipped = tree.classList.toggle('fw-embed__tree--clipped');
            button.textContent = clipped ? 'Show more' : 'Show less';
            button.setAttribute('aria-expanded', String(!clipped));
        });
    }
}

// --- scale switches ---
// A coefficient table's scale switch is a radio group named for its artifact and version. When the same embed
// appears twice on a page, this renames the later copy's group so each switch works alone.

let scaleSerial = 0;

export function enhanceScales(root = document) {
    if (typeof document === 'undefined') return;
    for (const scales of root.querySelectorAll('.fw-embed__scales')) {
        const inputs = [...scales.querySelectorAll('input[type="radio"]')];
        const name = inputs[0]?.name ?? '';
        if (name === '') continue;
        const owner = [...document.querySelectorAll('input[type="radio"]')].find((input) => input.name === name)?.closest('.fw-embed__scales');
        if (owner && owner !== scales) {
            const renamed = `${name}-r${++scaleSerial}`;
            for (const input of inputs) input.name = renamed;
        }
        // The page's parser checks one radio per name, so a repeated group may have lost its default
        for (const group of owner && owner !== scales ? [owner, scales] : [scales]) {
            const radios = [...group.querySelectorAll('input[type="radio"]')];
            if (radios.length > 0 && !radios.some((input) => input.checked)) radios[0].checked = true;
        }
    }
}

// --- variable tips ---
// Each term button opens its popover on click or tap through popovertarget. This adds hover for
// mice, places the open tip beside its button, closes it on scroll, and renumbers ids when the
// same embed appears twice on a page.

let tipsWatched = false;
let tipSerial = 0;

function placeTip(tip) {
    const button = tip.previousElementSibling;
    if (!button || typeof tip.getBoundingClientRect !== 'function') return;
    tip.setAttribute('data-fw-embed-placed', '');
    const anchor = button.getBoundingClientRect();
    const box = tip.getBoundingClientRect();
    const gap = 6;
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    let top = anchor.bottom + gap;
    if (top + box.height > height - 8 && anchor.top - gap - box.height >= 8) top = anchor.top - gap - box.height;
    const left = Math.max(8, Math.min(anchor.left, width - box.width - 8));
    tip.style.top = `${Math.round(top)}px`;
    tip.style.left = `${Math.round(left)}px`;
}

function isOpen(tip) {
    try { return tip.matches(':popover-open'); } catch { return false; }
}

function show(tip) {
    if (typeof tip.showPopover === 'function' && !isOpen(tip)) {
        try { tip.showPopover(); } catch { /* detached or unsupported */ }
    }
}

function hide(tip) {
    if (typeof tip.hidePopover === 'function' && isOpen(tip)) {
        try { tip.hidePopover(); } catch { /* already closed */ }
    }
}

export function enhanceTips(root = document) {
    if (typeof document === 'undefined') return;
    // Repeated ids (one artifact embedded twice) would open the first copy's tip
    for (const button of root.querySelectorAll('.fw-embed__term[popovertarget]')) {
        const tip = button.nextElementSibling;
        if (!tip || !tip.classList.contains('fw-embed__tip')) continue;
        if (document.getElementById(tip.id) !== tip) {
            tip.id = `fw-embed-tip-r${++tipSerial}`;
            button.setAttribute('popovertarget', tip.id);
        }
    }
    if (tipsWatched) return;
    tipsWatched = true;
    let timer = null;
    let hovered = null;
    const later = (fn) => { clearTimeout(timer); timer = setTimeout(fn, 120); };
    document.addEventListener('toggle', (event) => {
        const tip = event.target;
        if (tip instanceof Element && tip.classList.contains('fw-embed__tip') && event.newState === 'open') placeTip(tip);
    }, true);
    document.addEventListener('pointerover', (event) => {
        if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
        const button = event.target.closest('.fw-embed__term');
        const tip = event.target.closest('.fw-embed__tip') ?? button?.nextElementSibling;
        if (!tip || !tip.classList.contains('fw-embed__tip')) return;
        hovered = tip;
        later(() => { if (hovered === tip) show(tip); });
    });
    document.addEventListener('pointerout', (event) => {
        if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
        const from = event.target.closest('.fw-embed__term, .fw-embed__tip');
        if (!from) return;
        const to = event.relatedTarget instanceof Element ? event.relatedTarget.closest('.fw-embed__term, .fw-embed__tip') : null;
        const tip = from.classList.contains('fw-embed__tip') ? from : from.nextElementSibling;
        if (to === from || to === tip || to === tip?.previousElementSibling) return;
        hovered = null;
        // A tip opened by a click stays until the reader closes it
        later(() => { if (hovered !== tip && tip && !tip.hasAttribute('data-fw-embed-pinned')) hide(tip); });
    });
    document.addEventListener('click', (event) => {
        if (!(event.target instanceof Element)) return;
        const button = event.target.closest('.fw-embed__term');
        if (!button) return;
        const tip = button.nextElementSibling;
        if (!tip || !tip.classList.contains('fw-embed__tip')) return;
        // Hover already opened it: a click keeps it open instead of toggling it shut
        if (isOpen(tip) && !tip.hasAttribute('data-fw-embed-pinned')) {
            event.preventDefault();
            tip.setAttribute('data-fw-embed-pinned', '');
            return;
        }
        if (isOpen(tip)) tip.removeAttribute('data-fw-embed-pinned');
        else tip.setAttribute('data-fw-embed-pinned', '');
    }, true);
    document.addEventListener('toggle', (event) => {
        if (event.target instanceof Element && event.target.classList.contains('fw-embed__tip') && event.newState === 'closed') event.target.removeAttribute('data-fw-embed-pinned');
    }, true);
    window.addEventListener('scroll', () => {
        for (const tip of document.querySelectorAll('.fw-embed__tip[data-fw-embed-placed]')) if (isOpen(tip)) placeTip(tip);
    }, { passive: true, capture: true });
    window.addEventListener('resize', () => {
        for (const tip of document.querySelectorAll('.fw-embed__tip')) hide(tip);
    });
}

let vegaPromise = null;

function loadScript(entry) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = entry.src;
        script.async = false;
        if (entry.integrity) { script.integrity = entry.integrity; script.crossOrigin = 'anonymous'; }
        script.onload = () => resolve();
        script.onerror = () => reject(new EmbedError('vega', `Could not load ${entry.src}.`));
        document.head.append(script);
    });
}

export function loadVegaEmbed() {
    if (config.vegaEmbed) return Promise.resolve(config.vegaEmbed);
    if (typeof window !== 'undefined' && typeof window.vegaEmbed === 'function') return Promise.resolve(window.vegaEmbed);
    vegaPromise ??= config.vegaScripts.reduce((chain, entry) => chain.then(() => loadScript(entry)), Promise.resolve())
        .then(() => {
            if (typeof window.vegaEmbed !== 'function') throw new EmbedError('vega', 'vega-embed did not load.');
            return window.vegaEmbed;
        })
        .catch((error) => { vegaPromise = null; throw error; });
    return vegaPromise;
}

// [r, g, b, a] (0-255, alpha 0-1) for a CSS color, or null.
export function parseColor(value) {
    if (typeof value !== 'string' || value === '') return null;
    const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(value.trim());
    if (rgb) {
        const alpha = rgb[4] === undefined ? 1 : rgb[4].endsWith('%') ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
        return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), alpha];
    }
    if (value.trim() === 'transparent') return [0, 0, 0, 0];
    // Other syntaxes (color(), oklch(), color-mix()) resolve through a 1x1 canvas.
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return null;
        context.fillStyle = value;
        context.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
        // getImageData returns un-premultiplied channels.
        return a === 0 ? [0, 0, 0, 0] : [r, g, b, Math.round((a / 255) * 1000) / 1000];
    } catch {
        return null;
    }
}

function luminance([r, g, b]) {
    const channel = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function styleOf(element) {
    return typeof getComputedStyle === 'function' ? getComputedStyle(element) : null;
}

// The nearest background behind an element that is at least half opaque, as [r, g, b, alpha], or null.
export function pageBackground(element) {
    for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
        const color = parseColor(styleOf(node)?.backgroundColor);
        if (color && color[3] >= 0.5) return color;
    }
    return null;
}

// Whether the page around an element is dark. Order: explicit markers on the nearest ancestor
// ([data-theme], .dark, .light), the nearest opaque background, the computed color-scheme,
// and last the operating system preference.
export function prefersDark(element) {
    for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
        const theme = node.getAttribute('data-theme');
        if (theme === 'dark' || theme === 'light') return theme === 'dark';
        if (node.classList.contains('dark')) return true;
        if (node.classList.contains('light')) return false;
    }
    const background = pageBackground(element);
    if (background) return luminance(background) < 0.2;
    const scheme = (styleOf(element)?.colorScheme ?? '').trim().split(/\s+/);
    if (scheme.length === 1 && (scheme[0] === 'dark' || scheme[0] === 'light')) return scheme[0] === 'dark';
    return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
}


// --- chart safety ------------------------------------------------------------
// Stored specifications render in the host site's origin, so vega must not
// evaluate code or reach the network. SPEC.md, "Chart safety", lists the rules.

const refuse = () => Promise.reject(new EmbedError('blocked', 'Framework charts load no external resources.'));

// A vega loader that refuses every data load, image, and link.
export const blockingLoader = Object.freeze({ load: refuse, sanitize: refuse, http: refuse, file: refuse, options: Object.freeze({}) });

// True when the specification names an external resource: any string `url` property.
export function referencesUrl(value, depth = 0) {
    if (depth > 64 || value === null || typeof value !== 'object') return depth > 64;
    if (Array.isArray(value)) return value.some((item) => referencesUrl(item, depth + 1));
    for (const [key, item] of Object.entries(value)) {
        if (key === 'url' && typeof item === 'string') return true;
        if (referencesUrl(item, depth + 1)) return true;
    }
    return false;
}

// The specification vega receives: a copy without `usermeta`, whose embedOptions vega-embed would merge over ours.
// Null when it references a URL.
export function chartSpec(spec) {
    if (spec === null || typeof spec !== 'object' || Array.isArray(spec) || referencesUrl(spec)) return null;
    const copy = JSON.parse(JSON.stringify(spec));
    delete copy.usermeta;
    return copy;
}

function tooltipText(value) {
    if (value === null || value === undefined) return '';
    if (typeof value !== 'object') return String(value);
    return Object.entries(value).map(([key, item]) => `${key}: ${item !== null && typeof item === 'object' ? JSON.stringify(item) : String(item)}`).join('\n');
}

// One tooltip element per chart container, reused across redraws.
const tooltips = new WeakMap();

function removeTooltip(owner) {
    tooltips.get(owner)?.remove();
    tooltips.delete(owner);
}

// A vega tooltip handler that writes text only. With an owner (a chart container), every handler for that owner
// shares one tooltip element.
export function textTooltip(owner = null) {
    let own = null;
    return (handler, event, item, value) => {
        let tip = owner ? tooltips.get(owner) ?? null : own;
        const text = tooltipText(value);
        if (text === '') {
            if (tip) tip.hidden = true;
            return;
        }
        if (!tip || !tip.isConnected) {
            tip = document.createElement('div');
            tip.className = 'fw-embed__tooltip';
            tip.setAttribute('role', 'tooltip');
            document.body.append(tip);
            if (owner) tooltips.set(owner, tip); else own = tip;
        }
        tip.textContent = text;
        tip.hidden = false;
        // Below and right of the pointer, flipped or clamped to stay in the viewport
        const x = (event?.clientX ?? 0) + 12;
        const y = (event?.clientY ?? 0) + 12;
        const width = document.documentElement.clientWidth || window.innerWidth || 0;
        const height = document.documentElement.clientHeight || window.innerHeight || 0;
        // Measured at the corner, where nothing narrows it
        tip.style.left = '0px';
        tip.style.top = '0px';
        const box = tip.getBoundingClientRect();
        let left = x;
        let top = y;
        if (width > 0 && left + box.width > width - 8) left = Math.max(8, Math.min(x - 24 - box.width, width - box.width - 8));
        if (height > 0 && top + box.height > height - 8) top = Math.max(8, Math.min(y - 24 - box.height, height - box.height - 8));
        tip.style.left = `${Math.round(left)}px`;
        tip.style.top = `${Math.round(top)}px`;
    };
}

const COMPOSITE = ['facet', 'repeat', 'concat', 'hconcat', 'vconcat'];

function isVegaLite(spec) {
    const schema = typeof spec.$schema === 'string' ? spec.$schema : '';
    if (schema.includes('/vega-lite/')) return true;
    if (schema.includes('/vega/')) return false;
    return 'mark' in spec || 'layer' in spec;
}

// Single Vega-Lite views without a width fill their container. Facets fit through fitChart() (chart-fit.js); other
// composite views keep their own sizes.
export function responsiveSpec(spec) {
    if (!isVegaLite(spec) || spec.width !== undefined || COMPOSITE.some((key) => key in spec)) return spec;
    const encoding = spec.encoding ?? {};
    if (encoding.row || encoding.column || encoding.facet) return spec;
    return { ...spec, width: 'container', autosize: spec.autosize ?? { type: 'fit', contains: 'padding' } };
}

function rgba(color) {
    return color === null ? null : `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${Math.round(color[3] * 1000) / 1000})`;
}

// The category palette on a dark page, phiz's dark theme: lighter tints that keep their contrast on a dark
// background. It fills only a color or fill scale without its own range or scheme; Vega's default stays in light mode.
export const DARK_CATEGORY = Object.freeze(['#8AB4F8', '#FDBA74', '#F28B82', '#81C995', '#FDD663', '#C58AF9', '#78D9EC', '#FF8BCB', '#E8EAED', '#A8C7FA']);

// Font and colors from the page, so the chart matches the site. The specification's own config wins.
export function chartTheme(container) {
    const figure = container.closest('.fw-embed') ?? container;
    const style = styleOf(figure);
    const font = style?.fontFamily || 'sans-serif';
    const fgColor = parseColor(style?.color) ?? [0, 0, 0, 1];
    let muted = null;
    let border = null;
    if (style) {
        const probe = document.createElement('span');
        probe.style.cssText = 'position:absolute;visibility:hidden;color:var(--fw-embed-muted);border:1px solid var(--fw-embed-border)';
        figure.append(probe);
        const probeStyle = styleOf(probe);
        muted = parseColor(probeStyle?.color);
        border = parseColor(probeStyle?.borderTopColor);
        probe.remove();
    }
    // Without the stylesheet, derive muted text and borders from the text color.
    if (muted === null || (muted[3] === 1 && muted.slice(0, 3).join() === fgColor.slice(0, 3).join())) muted = [...fgColor.slice(0, 3), 0.64];
    if (border === null || border.slice(0, 3).join() === fgColor.slice(0, 3).join() && border[3] === 1) border = [...fgColor.slice(0, 3), 0.16];
    const fg = rgba(fgColor);
    const mutedColor = rgba(muted);
    const borderColor = rgba(border);
    const dark = prefersDark(container);
    const background = pageBackground(container);
    return {
        dark,
        // The page's background as an opaque color, for literal greys on a dark page; null when none is found.
        background: background ? `rgb(${background[0]}, ${background[1]}, ${background[2]})` : null,
        config: {
            background: 'transparent',
            font,
            title: { color: fg, subtitleColor: mutedColor, font },
            style: { 'guide-label': { fill: mutedColor, font }, 'guide-title': { fill: fg, font } },
            axis: { labelColor: mutedColor, titleColor: fg, gridColor: borderColor, domainColor: borderColor, tickColor: borderColor, labelFont: font, titleFont: font },
            legend: { labelColor: mutedColor, titleColor: fg, labelFont: font, titleFont: font },
            header: { labelColor: mutedColor, titleColor: fg, labelFont: font, titleFont: font },
            view: { stroke: borderColor },
            ...(dark ? { range: { category: [...DARK_CATEGORY] } } : {}),
        },
    };
}

// The specification as drawn: on a dark page, literal greys in marks are mixed from the page's background toward its
// text color (chart-colors.js).
export function themedSpec(spec, theme) {
    return responsiveSpec(theme.dark ? darkLiteralColors(spec, theme.config.title.color, { background: theme.background ?? null }) : spec);
}

// vega-embed options. Site options come first; the safety options always win.
export function chartOptions(container, theme = chartTheme(container)) {
    return {
        renderer: 'svg',
        ...(theme.dark ? { theme: 'dark' } : {}),
        config: theme.config,
        ...config.vegaOptions,
        actions: false,
        ast: true,
        ...(config.vegaInterpreter ? { expr: config.vegaInterpreter } : {}),
        loader: blockingLoader,
        tooltip: textTooltip(container),
    };
}

const drawn = new WeakMap();
const waiting = new WeakMap();
let themeObserver = null;
let themeScheduled = false;

function themeKey(theme) {
    return JSON.stringify(theme);
}

// --- themed figures ---
// An SVG figure with light and dark copies ships as <picture> whose dark source is off (media="not all"). The script
// turns it on for screens when the page is dark, and a site's theme toggle switches it. Print keeps the light copy.

const themedPictures = new WeakSet();

function applyPictureTheme(picture) {
    const source = picture.querySelector('source');
    if (!source) return;
    const media = prefersDark(picture) ? 'screen' : 'not all';
    if (source.media !== media) source.media = media;
}

export function enhanceImages(root = document) {
    if (typeof document === 'undefined') return 0;
    const pictures = [...root.querySelectorAll('picture[data-fw-embed-themed]')];
    for (const picture of pictures) {
        themedPictures.add(picture);
        applyPictureTheme(picture);
    }
    if (pictures.length > 0) watchThemes();
    return pictures.length;
}

// --- page theme ---
// Each figure gets data-fw-embed-theme="dark" or "light" from prefersDark(), and the stylesheet keys its dark colors
// on it. Without this script, the stylesheet falls back to the page's markers and the operating system preference.

const themedEmbeds = new WeakSet();

function applyEmbedTheme(figure) {
    const theme = prefersDark(figure) ? 'dark' : 'light';
    if (figure.getAttribute('data-fw-embed-theme') !== theme) figure.setAttribute('data-fw-embed-theme', theme);
}

export function enhanceThemes(root = document) {
    if (typeof document === 'undefined') return 0;
    const figures = [...root.querySelectorAll('.fw-embed')];
    if (root instanceof Element && root.classList.contains('fw-embed')) figures.unshift(root);
    for (const figure of figures) {
        themedEmbeds.add(figure);
        applyEmbedTheme(figure);
    }
    if (figures.length > 0) watchThemes();
    return figures.length;
}

function recheckThemes() {
    themeScheduled = false;
    for (const figure of document.querySelectorAll('.fw-embed')) {
        if (themedEmbeds.has(figure)) applyEmbedTheme(figure);
    }
    for (const picture of document.querySelectorAll('picture[data-fw-embed-themed]')) {
        if (themedPictures.has(picture)) applyPictureTheme(picture);
    }
    for (const container of document.querySelectorAll('[data-fw-embed-chart]')) {
        const state = drawn.get(container);
        if (state?.key && themeKey(chartTheme(container)) !== state.key) drawChart(container);
    }
}

function scheduleThemeCheck() {
    if (themeScheduled) return;
    themeScheduled = true;
    (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : setTimeout)(recheckThemes);
}

// Re-draws charts and re-picks themed figures when the site switches themes on <html> or <body>, or the OS preference changes.
function watchThemes() {
    if (themeObserver || typeof MutationObserver !== 'function') return;
    themeObserver = new MutationObserver(scheduleThemeCheck);
    const options = { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] };
    themeObserver.observe(document.documentElement, options);
    if (document.body) themeObserver.observe(document.body, options);
    if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', scheduleThemeCheck);
}

// Re-draws fitted facets when their container's width changes, a quarter second after the last change.
let resizeObserver = null;
const resizeTimers = new Map();

function resized(container) {
    resizeTimers.delete(container);
    const state = drawn.get(container);
    if (!container.isConnected || !state) { resizeObserver?.unobserve(container); return; }
    const view = container.querySelector('.fw-embed__chart-view');
    if (Number.isFinite(state.width) && view && Math.abs(view.clientWidth - state.width) >= 1) drawChart(container);
}

function watchSize(container) {
    if (typeof ResizeObserver !== 'function') return;
    resizeObserver ??= new ResizeObserver((entries) => {
        for (const { target } of entries) {
            clearTimeout(resizeTimers.get(target));
            resizeTimers.set(target, setTimeout(() => resized(target), 250));
        }
    });
    resizeObserver.observe(container);
}

// Release Vega listeners even when a host replaces markup without calling mount().
function disposeChart(container) {
    const state = drawn.get(container);
    drawn.delete(container);
    waiting.get(container)?.unobserve(container);
    waiting.delete(container);
    resizeObserver?.unobserve(container);
    clearTimeout(resizeTimers.get(container));
    resizeTimers.delete(container);
    state?.result?.finalize?.();
    removeTooltip(container);
    container.querySelector('.fw-embed__chart-view')?.remove();
    container.querySelector('.fw-embed__fallback')?.classList.remove('fw-embed__sr-only');
    delete container.dataset.fwEmbedChartState;
}

function teardown(root) {
    if (root.matches?.('[data-fw-embed-chart-state]')) disposeChart(root);
    for (const chart of root.querySelectorAll('[data-fw-embed-chart-state]')) disposeChart(chart);
}

let removalObserver;
function watchRemovals() {
    if (removalObserver || typeof MutationObserver !== 'function') return;
    removalObserver = new MutationObserver((records) => {
        for (const record of records) {
            for (const node of record.removedNodes) {
                if (node.nodeType === 1 && !node.isConnected) teardown(node);
            }
        }
    });
    removalObserver.observe(document, { childList: true, subtree: true });
}

async function drawChart(container) {
    const previous = drawn.get(container);
    const pending = { result: previous?.result };
    drawn.set(container, pending);
    if (!previous) container.dataset.fwEmbedChartState = 'loading';
    try {
        const script = container.querySelector('script[type="application/json"]');
        const spec = chartSpec(JSON.parse(script?.textContent ?? 'null'));
        if (spec === null) throw new EmbedError('blocked', 'The chart has no usable inline specification.');
        const vegaEmbed = await loadVegaEmbed();
        if (drawn.get(container) !== pending) return;
        const theme = chartTheme(container);
        // Attach before drawing so a container-width view can measure itself. A redraw keeps the old height.
        const old = container.querySelector('.fw-embed__chart-view');
        const view = document.createElement('div');
        view.className = 'fw-embed__chart-view';
        if (old) view.style.minHeight = `${old.offsetHeight}px`;
        pending.result?.finalize?.();
        pending.result = null;
        if (tooltips.has(container)) tooltips.get(container).hidden = true;
        old?.remove();
        container.prepend(view);
        const width = view.clientWidth;
        const result = await fitChart(vegaEmbed, view, themedSpec(spec, theme), chartOptions(container, theme), width);
        view.style.minHeight = '';
        if (drawn.get(container) !== pending) { result?.finalize?.(); return; }
        drawn.set(container, { key: themeKey(theme), result, width: result?.fitted ? width : null });
        if (result?.fitted) watchSize(container);
        container.querySelector('.fw-embed__fallback')?.classList.add('fw-embed__sr-only');
        container.dataset.fwEmbedChartState = 'ready';
        watchThemes();
    } catch (error) {
        if (drawn.get(container) !== pending) return;
        disposeChart(container);
        container.dataset.fwEmbedChartState = 'error';
    }
}

// Draw every [data-fw-embed-chart] under root once it nears the viewport. vega loads on first use.
export function enhanceCharts(root = document, options = {}) {
    const charts = [...root.querySelectorAll('[data-fw-embed-chart]:not([data-fw-embed-chart-state])')];
    if (charts.length === 0) return 0;
    watchRemovals();
    const lazy = options.lazy !== false && typeof IntersectionObserver === 'function';
    if (!lazy) {
        charts.forEach(drawChart);
        return charts.length;
    }
    const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (!entry.isIntersecting || waiting.get(entry.target) !== observer) continue;
            waiting.delete(entry.target);
            observer.unobserve(entry.target);
            drawChart(entry.target);
        }
    }, { rootMargin: '200px' });
    for (const chart of charts) {
        chart.dataset.fwEmbedChartState = 'waiting';
        waiting.set(chart, observer);
        observer.observe(chart);
    }
    return charts.length;
}

const Base = typeof HTMLElement === 'undefined' ? class {} : HTMLElement;

// <framework-artifact src="https://framework.pub/d/..."> in light DOM, so site CSS applies.
// A stored document in a child <script type="application/json"> renders without fetching.
// Otherwise its children stay as the fallback until the document loads.
export class FrameworkArtifactElement extends Base {
    static get observedAttributes() { return ['src']; }

    connectedCallback() {
        this._connected = true;
        if (this.getAttribute('data-fw-embed-state') === 'ready' && this._source === this.getAttribute('src')) {
            enhanceCharts(this);
            enhanceImages(this);
            enhanceThemes(this);
            return;
        }
        // Parsed before its children, as when this script runs in <head> without defer: a stored
        // document may still be on its way, so wait for the rest of the page before fetching src.
        if (document.readyState === 'loading' && !this.storedDocument()) {
            if (!this._waiting) {
                this._waiting = true;
                document.addEventListener('DOMContentLoaded', () => {
                    this._waiting = false;
                    if (this.isConnected && this.getAttribute('data-fw-embed-state') !== 'ready') this.load();
                }, { once: true });
            }
            return;
        }
        this.load();
    }

    disconnectedCallback() {
        this._connected = false;
        queueMicrotask(() => {
            if (this.isConnected) return;
            this._request?.abort();
            this._request = null;
            teardown(this);
        });
    }

    // An upgrade reports existing attributes before connectedCallback, which loads them; later changes load here.
    attributeChangedCallback(name, previous, next) {
        if (previous === next) return;
        if (this._connected && this.isConnected && !this._waiting) this.load();
        else this.resetSource();
    }

    resetSource() {
        this._request?.abort();
        this._request = null;
        if (this._fallback) {
            teardown(this);
            this.replaceChildren(...this._fallback);
            this._fallback = null;
        }
        this.removeAttribute('data-fw-embed-state');
    }

    // A stored document in a direct <script type="application/json"> child, if any.
    storedDocument() {
        const script = [...this.children].find((child) => child.tagName === 'SCRIPT' && child.getAttribute('type') === 'application/json');
        if (!script) return null;
        try {
            const doc = JSON.parse(script.textContent);
            return isDocument(doc) ? doc : null;
        } catch {
            return null;
        }
    }

    async load() {
        this.resetSource();
        const stored = this.storedDocument();
        if (stored) {
            this.show(stored);
            return;
        }
        const src = this.getAttribute('src');
        if (src === null) return;
        this.setAttribute('data-fw-embed-state', 'loading');
        const request = new AbortController();
        this._request = request;
        try {
            const doc = await fetchEmbed(src, { signal: request.signal });
            if (this._request !== request) return;
            if (doc === null) { this.setAttribute('data-fw-embed-state', 'gone'); return; }
            this.show(doc);
        } catch (error) {
            if (this._request !== request) return;
            this.setAttribute('data-fw-embed-state', 'error');
            this.dispatchEvent(new CustomEvent('framework-embed:error', { detail: { error } }));
        } finally {
            if (this._request === request) this._request = null;
        }
    }

    show(doc) {
        this._source = this.getAttribute('src');
        this._fallback = [...this.childNodes].filter((node) => !node.matches?.('script[type="application/json"]'));
        mount(this, doc);
        this.setAttribute('data-fw-embed-state', 'ready');
        this.dispatchEvent(new CustomEvent('framework-embed:load', { detail: { doc } }));
    }
}

export function defineElement(name = 'framework-artifact') {
    if (typeof customElements === 'undefined' || customElements.get(name)) return false;
    customElements.define(name, class extends FrameworkArtifactElement {});
    return true;
}

let printing = false;

// Opens every closed .fw-embed__details for printing and closes them again afterward,
// for browsers whose print styles cannot reveal closed <details> content.
export function expandDetailsForPrint() {
    if (printing || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    printing = true;
    let opened = [];
    window.addEventListener('beforeprint', () => {
        opened = [...document.querySelectorAll('details.fw-embed__details:not([open]), details.fw-embed__fold:not([open])')];
        for (const details of opened) details.open = true;
    });
    window.addEventListener('afterprint', () => {
        for (const details of opened) details.open = false;
        opened = [];
    });
}
