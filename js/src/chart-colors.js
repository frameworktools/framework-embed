// Literal grey, black, and white mark colors on a dark page. A plot description keeps the colors its author set,
// such as a grey90 band or black annotation text. On a dark page each becomes the page's text color at the
// opacity that keeps its light-page contrast: alpha 1 - v/255 for a grey of level v, times the color's own alpha.
// grey90 is the text color at 10%, black is the text color, and white is transparent. Colors with any hue, scale
// ranges, and schemes encode data and are left alone. SPEC.md, "Chart display", describes the rule.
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

// The color a literal grey becomes on a dark page whose text is `foreground`, or the value unchanged.
export function darkGrey(value, foreground) {
    const grey = greyLevel(value);
    const fg = rgbaOf(foreground);
    if (grey === null || fg === null) return value;
    const alpha = Math.round((1 - grey.level / 255) * grey.alpha * fg[3] * 1000) / 1000;
    return `rgba(${fg[0]}, ${fg[1]}, ${fg[2]}, ${alpha})`;
}

// Maps color, fill, and stroke on a mark definition or config block, and on the parts of composite marks.
function mapProperties(node, foreground) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    for (const [key, item] of Object.entries(node)) {
        if (COLOR_PROPERTIES.includes(key) && typeof item === 'string') node[key] = darkGrey(item, foreground);
        else if (item && typeof item === 'object' && !Array.isArray(item) && key !== 'tooltip') mapProperties(item, foreground);
    }
}

// Maps the `value` of color, fill, and stroke channels, and of their conditions.
function mapEncoding(encoding, foreground) {
    if (!encoding || typeof encoding !== 'object') return;
    for (const name of COLOR_PROPERTIES) {
        const definition = encoding[name];
        if (!definition || typeof definition !== 'object') continue;
        if (typeof definition.value === 'string') definition.value = darkGrey(definition.value, foreground);
        for (const condition of [definition.condition].flat()) {
            if (condition && typeof condition === 'object' && typeof condition.value === 'string') condition.value = darkGrey(condition.value, foreground);
        }
    }
}

function mapView(node, foreground, depth) {
    if (depth > 64 || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((item) => mapView(item, foreground, depth + 1)); return; }
    for (const [key, item] of Object.entries(node)) {
        if (SKIP.has(key)) continue;
        if (key === 'mark') mapProperties(item, foreground);
        else if (key === 'encoding') mapEncoding(item, foreground);
        else mapView(item, foreground, depth + 1);
    }
}

// A copy of a Vega-Lite spec for a dark page, with literal greys in marks, value encodings, and, unless
// options.config is false, the config's mark defaults and named styles drawn in the foreground color.
// Pass config: false when the spec's config already has its own dark variant, as phiz's does.
export function darkLiteralColors(spec, foreground, options = {}) {
    if (!spec || typeof spec !== 'object' || Array.isArray(spec) || rgbaOf(foreground) === null) return spec;
    const copy = JSON.parse(JSON.stringify(spec));
    mapView(copy, foreground, 0);
    if (options.config !== false && copy.config && typeof copy.config === 'object') {
        for (const type of MARK_TYPES) mapProperties(copy.config[type], foreground);
        for (const style of Object.values(copy.config.style ?? {})) mapProperties(style, foreground);
    }
    return copy;
}
