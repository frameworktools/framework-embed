// Faceted Vega-Lite charts sized to their container. Vega-Lite gives a facet's panels a fixed width, since
// width: "container" does not apply to them, so a three-panel chart is wider than a narrow figure. fitChart() sets the
// panel width from the container's width, draws, compares the drawn width with the container, and corrects once.
// SPEC.md, "Chart display", describes the rule.
// No imports: Framework Cloud's chart page uses this module through the bundle's FrameworkEmbed global.

export const FIT = Object.freeze({
    // Room for the y axis, its title, and Vega's padding, until the first drawing measures it.
    overhead: 70,
    // Vega-Lite's default space between facet panels.
    spacing: 20,
    // A wrapped facet drops columns, keeping its order, rather than draw panels narrower than this.
    minPanel: 120,
    // Panel height to width: about square, as ggplot draws three panels in a 10 by 3.5 inch figure.
    aspect: 0.9,
    // Panel heights. The maximum is Vega-Lite's default height, so a wide figure draws no taller than before.
    minHeight: 140,
    maxHeight: 300,
    // Smallest panel width a correction may set.
    floor: 40,
});

const CONCAT = ['vconcat', 'hconcat', 'concat'];

function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isVegaLite(spec) {
    const schema = typeof spec.$schema === 'string' ? spec.$schema : '';
    return !schema.includes('/vega/');
}

function sizable(value) {
    return value === undefined || value === 'container';
}

function fieldOf(def) {
    return isObject(def) && typeof def.field === 'string' && !/[.[\]\\]/.test(def.field) ? def.field : null;
}

// Inline rows for a view: its own data, or the nearest enclosing view's. Null when they can't be read here.
function rowsOf(data, datasets) {
    if (!isObject(data)) return null;
    if (Array.isArray(data.values)) return data.values;
    if (typeof data.name === 'string' && Array.isArray(datasets?.[data.name])) return datasets[data.name];
    return null;
}

function distinct(rows, field) {
    if (!rows || !field) return null;
    const seen = new Set();
    for (const row of rows) if (isObject(row) && row[field] !== undefined && row[field] !== null) seen.add(String(row[field]));
    return seen.size || null;
}

// The facet a chart can fit: {view, panel, wrap, columns, count, spacing}, or null. view holds the facet; panel is
// the object whose width and height are the panels'. Only a chart with exactly one facet, at the top or inside
// concat wrappers, fits. Repeat views, Vega specifications, and panels with a set width keep their sizes.
export function facetLayout(spec) {
    if (!isObject(spec) || !isVegaLite(spec)) return null;
    const found = [];
    let blocked = false;
    const visit = (node, data, filtered) => {
        if (!isObject(node) || blocked) return;
        if ('repeat' in node) { blocked = true; return; }
        // A view with its own data starts afresh; a transform may drop or add facet values.
        const own = node.data !== undefined;
        const rows = own ? rowsOf(node.data, spec.datasets) : data;
        const changed = (own ? false : filtered) || (Array.isArray(node.transform) && node.transform.length > 0);
        for (const key of CONCAT) if (Array.isArray(node[key])) node[key].forEach((child) => visit(child, rows, changed));
        if (isObject(node.facet) && isObject(node.spec)) {
            found.push({ view: node, panel: node.spec, def: node.facet, columns: node.columns, rows, filtered: changed });
            return;
        }
        const encoding = isObject(node.encoding) ? node.encoding : {};
        if ((encoding.facet || encoding.column || encoding.row) && ('mark' in node || 'layer' in node)) {
            const def = encoding.facet ?? { ...(encoding.row ? { row: encoding.row } : {}), ...(encoding.column ? { column: encoding.column } : {}) };
            found.push({ view: node, panel: node, def, columns: encoding.facet?.columns ?? node.columns, rows, filtered: changed, encoded: true });
        }
    };
    visit(spec, undefined, false);
    if (blocked || found.length !== 1) return null;
    const { view, panel, def, rows, filtered } = found[0];
    if (!sizable(panel.width) || panel.height !== undefined && typeof panel.height !== 'number' && panel.height !== 'container') return null;
    const grid = 'row' in def || 'column' in def;
    const wrapField = grid ? null : fieldOf(def);
    const columnField = grid ? fieldOf(def.column) : null;
    const count = filtered ? null : distinct(rows, wrapField ?? columnField);
    let columns;
    if (grid) {
        // A grid's columns are its column field's values; a grid with rows only has one.
        if (!def.column) columns = 1;
        else if (count) columns = count;
        else return null;
    } else {
        const declared = Number.isInteger(found[0].columns) && found[0].columns > 0 ? found[0].columns : null;
        // Vega-Lite puts every panel of a facet without columns in one row.
        columns = Math.min(declared ?? count ?? Infinity, count ?? Infinity);
        if (!Number.isFinite(columns)) return null;
    }
    const spacing = typeof view.spacing === 'number' ? view.spacing
        : isObject(view.spacing) && typeof view.spacing.column === 'number' ? view.spacing.column
            : typeof spec.config?.facet?.spacing === 'number' ? spec.config.facet.spacing : FIT.spacing;
    return { view, panel, wrap: !grid, columns, count, spacing, encoded: !!found[0].encoded };
}

// Columns and panel size for a container width. A wrapped facet drops columns until its panels are at least
// FIT.minPanel wide, or it has one; panels keep ggplot's order, row by row.
export function fitPlan(layout, width, overhead = FIT.overhead) {
    let columns = layout.columns;
    const panelAt = (n) => Math.floor((width - overhead - layout.spacing * (n - 1)) / n);
    if (layout.wrap) while (columns > 1 && panelAt(columns) < FIT.minPanel) columns -= 1;
    const panel = Math.max(FIT.floor, panelAt(columns));
    return { columns, panel, height: heightFor(panel) };
}

export function heightFor(panel) {
    return Math.round(Math.min(FIT.maxHeight, Math.max(FIT.minHeight, panel * FIT.aspect)));
}

function copyPath(spec, target) {
    // A copy of spec in which every object on the way to target is new; target's copy is returned too.
    let copy = null;
    const walk = (node) => {
        if (node === target) { copy = { ...node }; return copy; }
        if (Array.isArray(node)) {
            let changed = false;
            const out = node.map((item) => { const next = walk(item); if (next !== item) changed = true; return next; });
            return changed ? out : node;
        }
        if (!isObject(node)) return node;
        let out = node;
        for (const key of [...CONCAT, 'spec']) {
            if (node[key] === undefined) continue;
            const next = walk(node[key]);
            if (next !== node[key]) { if (out === node) out = { ...node }; out[key] = next; }
        }
        return out;
    };
    const root = walk(spec);
    return { root, copy };
}

// The specification with the planned panel size and columns. The original is left unchanged.
export function fittedSpec(spec, layout, plan) {
    const { root, copy: view } = copyPath(spec, layout.view);
    if (!view) return spec;
    let panel = view;
    if (layout.panel !== layout.view) {
        panel = { ...layout.panel };
        view.spec = panel;
    }
    panel.width = plan.panel;
    if (panel.height === undefined || panel.height === 'container') panel.height = plan.height;
    if (layout.wrap && plan.columns !== layout.columns) {
        if (layout.encoded && isObject(view.encoding?.facet)) view.encoding = { ...view.encoding, facet: { ...view.encoding.facet, columns: plan.columns } };
        else view.columns = plan.columns;
    }
    // A fitted view that held width: "container" no longer needs autosize fit, which facets don't support.
    if (layout.encoded && isObject(panel.autosize) && panel.autosize.type === 'fit') delete panel.autosize;
    return root;
}

function drawnWidth(result) {
    const host = result?.view?.container?.() ?? null;
    const node = host?.querySelector?.('svg, canvas');
    const width = node?.getBoundingClientRect?.().width;
    return Number.isFinite(width) && width > 0 ? width : null;
}

// Draws spec with vegaEmbed into element at the given container width. A facet that can fit is sized to it,
// drawn, measured, and corrected once; anything else draws as given. On error the unfitted spec draws.
export async function fitChart(vegaEmbed, element, spec, options, width) {
    const layout = Number.isFinite(width) && width > 0 ? facetLayout(spec) : null;
    if (!layout) return vegaEmbed(element, spec, options);
    let result = null;
    try {
        let plan = fitPlan(layout, width);
        result = await vegaEmbed(element, fittedSpec(spec, layout, plan), options);
        // Everything but the panels keeps its size, so the difference spreads over the drawn columns. A second pass
        // runs only when the first leaves the chart wider than the container, as when its columns changed and the
        // last tick label moved; it keeps the columns it has.
        for (let pass = 0; pass < 2; pass += 1) {
            const drawn = drawnWidth(result);
            if (drawn === null || drawn <= width + 0.5 && (pass > 0 || drawn >= width - 4)) break;
            const overhead = drawn - plan.panel * plan.columns - layout.spacing * (plan.columns - 1);
            const next = pass === 0 ? fitPlan(layout, width, overhead)
                : fitPlan({ ...layout, columns: plan.columns, wrap: false }, width, overhead);
            if (next.columns === plan.columns && next.panel === plan.panel) break;
            plan = next;
            result.finalize?.();
            element.textContent = '';
            result = await vegaEmbed(element, fittedSpec(spec, layout, plan), options);
        }
        result.fitted = plan;
        return result;
    } catch (error) {
        result?.finalize?.();
        element.textContent = '';
        return vegaEmbed(element, spec, options);
    }
}
