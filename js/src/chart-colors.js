// Literal grey, black, and white mark colors on a dark page. A plot description keeps the colors its author set,
// such as a grey90 band or black annotation text. On a dark page each keeps the contrast it had on a white page: a
// grey of level v becomes the opaque mix B + (F - B) x (1 - v/255) of the page background B and the text color F,
// with the color's own alpha. grey90 is the background plus 10% of the text color, black is the text color, and
// white is the background, so pie separators stay gaps and white labels stay readable on colored marks. Without a
// known background, a grey becomes the text color at alpha (1 - v/255) times its own alpha. Colors with any hue,
// scale ranges, and schemes encode data and are left alone. SPEC.md, "Chart display", describes the rule.
// No imports: Framework Cloud's chart page uses this module through the bundle's FrameworkEmbed global.

// CSS color names Vega accepts whose red, green, and blue are equal.
const NAMED_GREYS = Object.freeze({
    black: 0, dimgray: 105, dimgrey: 105, gray: 128, grey: 128, darkgray: 169, darkgrey: 169, silver: 192,
    lightgray: 211, lightgrey: 211, gainsboro: 220, whitesmoke: 245, white: 255,
});

const MARK_TYPES = ['mark', 'arc', 'area', 'bar', 'circle', 'geoshape', 'image', 'line', 'point', 'rect', 'rule', 'square',
    'text', 'tick', 'trail', 'boxplot', 'errorband', 'errorbar'];
const COLOR_PROPERTIES = ['color', 'fill', 'stroke'];
// Parts of a spec that hold data, settings, or selections rather than marks.
const SKIP = new Set(['data', 'datasets', 'config', 'usermeta', 'params', 'transform', 'projection', 'resolve']);

function channel(text, max) {
    const number = parseFloat(text);
    if (!Number.isFinite(number)) return null;
    return text.trim().endsWith('%') ? (number / 100) * max : number;
}

function alphaOf(text) {
    if (text === undefined) return 1;
    const alpha = channel(text, 1);
    return alpha === null ? null : Math.min(1, Math.max(0, alpha));
}

// {level, alpha} for a CSS color whose red, green, and blue are equal, or null.
export function greyLevel(value) {
    if (typeof value !== 'string') return null;
    const text = value.trim().toLowerCase();
    if (Object.hasOwn(NAMED_GREYS, text)) return { level: NAMED_GREYS[text], alpha: 1 };
    const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.exec(text);
    if (hex) {
        const digits = hex[1].length <= 4 ? [...hex[1]].map((d) => d + d) : hex[1].match(/../g);
        const [r, g, b, a] = digits.map((pair) => parseInt(pair, 16));
        return r === g && g === b ? { level: r, alpha: a === undefined ? 1 : a / 255 } : null;
    }
    const fn = /^(rgba?|hsla?)\(\s*([^,\s/]+)[\s,]+([^,\s/]+)[\s,]+([^,\s/]+)(?:\s*[,/]\s*([^,\s/)]+))?\s*\)$/.exec(text);
    if (!fn) return null;
    const alpha = alphaOf(fn[5]);
    if (alpha === null) return null;
    if (fn[1].startsWith('rgb')) {
        const [r, g, b] = [fn[2], fn[3], fn[4]].map((part) => channel(part, 255));
        return r !== null && r === g && g === b ? { level: Math.min(255, Math.max(0, r)), alpha } : null;
    }
    const saturation = channel(fn[3], 100);
    const lightness = channel(fn[4], 100);
    return saturation === 0 && lightness !== null ? { level: Math.min(255, Math.max(0, (lightness / 100) * 255)), alpha } : null;
}

function rgbaOf(foreground) {
    if (Array.isArray(foreground)) return [foreground[0], foreground[1], foreground[2], foreground[3] ?? 1];
    const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(String(foreground ?? '').trim());
    if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), alphaOf(rgb[4]) ?? 1];
    const hex = /^#([\da-f]{6})$/i.exec(String(foreground ?? '').trim());
    if (hex) return [...hex[1].match(/../g).map((pair) => parseInt(pair, 16)), 1];
    return null;
}

const round3 = (n) => Math.round(n * 1000) / 1000;

// The color a literal grey becomes on a dark page whose text is `foreground` and whose background is `background`,
// or the value unchanged. With a background, the result is opaque but for the grey's own alpha; a foreground with
// alpha is first laid over the background. Without one (null, unreadable, or transparent), the grey becomes the
// foreground at the opacity that keeps its contrast.
export function darkGrey(value, foreground, background = null) {
    const grey = greyLevel(value);
    const fg = rgbaOf(foreground);
    if (grey === null || fg === null) return value;
    const share = 1 - grey.level / 255;
    const bg = background === null || background === undefined ? null : rgbaOf(background);
    if (bg === null || bg[3] === 0) return `rgba(${fg[0]}, ${fg[1]}, ${fg[2]}, ${round3(share * grey.alpha * fg[3])})`;
    const [r, g, b] = [0, 1, 2].map((i) => {
        const text = bg[i] + (fg[i] - bg[i]) * fg[3];
        return Math.round(bg[i] + (text - bg[i]) * share);
    });
    return `rgba(${r}, ${g}, ${b}, ${round3(grey.alpha)})`;
}

// Maps color, fill, and stroke on a mark definition or config block, and on the parts of composite marks.
function mapProperties(node, colors) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    for (const [key, item] of Object.entries(node)) {
        if (COLOR_PROPERTIES.includes(key) && typeof item === 'string') node[key] = darkGrey(item, colors.foreground, colors.background);
        else if (item && typeof item === 'object' && !Array.isArray(item) && key !== 'tooltip') mapProperties(item, colors);
    }
}

// Maps the `value` of color, fill, and stroke channels, and of their conditions.
function mapEncoding(encoding, colors) {
    if (!encoding || typeof encoding !== 'object') return;
    for (const name of COLOR_PROPERTIES) {
        const definition = encoding[name];
        if (!definition || typeof definition !== 'object') continue;
        if (typeof definition.value === 'string') definition.value = darkGrey(definition.value, colors.foreground, colors.background);
        for (const condition of [definition.condition].flat()) {
            if (condition && typeof condition === 'object' && typeof condition.value === 'string') condition.value = darkGrey(condition.value, colors.foreground, colors.background);
        }
    }
}

function mapView(node, colors, depth) {
    if (depth > 64 || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((item) => mapView(item, colors, depth + 1)); return; }
    for (const [key, item] of Object.entries(node)) {
        if (SKIP.has(key)) continue;
        if (key === 'mark') mapProperties(item, colors);
        else if (key === 'encoding') mapEncoding(item, colors);
        else mapView(item, colors, depth + 1);
    }
}

// A copy of a Vega-Lite spec for a dark page, with literal greys in marks, value encodings, and, unless
// options.config is false, the config's mark defaults and named styles mixed from options.background (the page's
// background, when known) toward the foreground color. Pass config: false when the spec's config already has its
// own dark variant, as phiz's does.
export function darkLiteralColors(spec, foreground, options = {}) {
    if (!spec || typeof spec !== 'object' || Array.isArray(spec) || rgbaOf(foreground) === null) return spec;
    const colors = { foreground, background: options.background ?? null };
    const copy = JSON.parse(JSON.stringify(spec));
    mapView(copy, colors, 0);
    if (options.config !== false && copy.config && typeof copy.config === 'object') {
        for (const type of MARK_TYPES) mapProperties(copy.config[type], colors);
        for (const style of Object.values(copy.config.style ?? {})) mapProperties(style, colors);
    }
    return copy;
}
