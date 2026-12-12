export interface EmbedDocument {
    schema: 'framework.embed/v1';
    key?: string;
    version?: number;
    latest_version?: number;
    kind: 'model' | 'table' | 'test' | 'code_snippet' | 'dag' | 'tree' | 'image' | 'vega-lite' | 'page' | string;
    title?: string | null;
    description?: string | null;
    alt?: string | null;
    url: string;
    embed_url?: string;
    published_at?: string | null;
    author?: { name: string; url?: string | null } | null;
    provider?: { name: string; url: string } | null;
    attribution?: { text: string; url: string } | null;
    data?: Record<string, unknown> | null;
    spec?: Record<string, unknown> | null;
    image?: { url: string; content_type?: string | null; width?: number | null; height?: number | null; light_url?: string | null; dark_url?: string | null } | null;
    [field: string]: unknown;
}

export interface ArtifactUrlMatch {
    type: 'key' | 'path' | 'go' | 'embed';
    origin: string;
    url: string;
    key: string | null;
    handle: string | null;
    project: string | null;
    slug: string | null;
    version: number | null;
}

export interface VegaScript { src: string; integrity?: string }

export interface Config {
    hosts: string[];
    vegaScripts: VegaScript[];
    vegaEmbed: ((el: HTMLElement, spec: object, options?: object) => Promise<unknown>) | null;
    vegaInterpreter: object | null;
    vegaOptions: Record<string, unknown>;
}

export const DATA_PLACES: 3;
export const RESULT_PLACES: 2;
export const ROW_LIMIT: number;
export const FEATURE_LIMIT: number;
export const DEFAULT_HOSTS: readonly string[];
export const DEFAULT_VEGA_SCRIPTS: readonly VegaScript[];

/** Escaped HTML for an embed document. Pure; the PHP renderer returns the same bytes. */
export function render(doc: EmbedDocument): string;
export function escapeHtml(value: unknown): string;
export function safeUrl(value: unknown): string | null;
export function scriptJson(value: unknown): string;

/** places: 3 for data tables (default), 2 for model and test results. */
export function formatNumber(x: unknown, decimal?: boolean, places?: 2 | 3): string;
export function formatPValue(p: unknown): string;
export function formatPercent(x: unknown): string;
export function formatValue(value: unknown, decimal?: boolean, places?: 2 | 3): string;
export function formatFixed(x: number, places?: number): string;
export function formatScientific(x: number, significant?: number): string;

/** Hosts are bare names (https only) or origins such as "http://localhost:8000". */
export function allowedOrigin(url: string, hosts?: readonly string[]): string | null;
export function isAllowedUrl(url: string, hosts?: readonly string[]): boolean;
export function matchArtifactUrl(url: string, hosts?: readonly string[]): ArtifactUrlMatch | null;
export function embedRequestUrl(url: string, hosts?: readonly string[]): string | null;

export function configure(options?: Partial<Omit<Config, 'vegaScripts'>> & { vegaScripts?: Array<string | VegaScript> }): Config;
/** Resolves to null when the artifact is gone (404 or 410). Throws EmbedError for hosts that are not allowed. */
export function fetchEmbed(url: string, options?: { hosts?: readonly string[]; fetch?: typeof fetch; signal?: AbortSignal }): Promise<EmbedDocument | null>;
export function mount(element: Element, doc: EmbedDocument, options?: { lazy?: boolean }): Element | null;
export function enhanceCharts(root?: ParentNode, options?: { lazy?: boolean }): number;
/** Adds hover and placement to variable tips under root, and renumbers repeated tip ids. */
export function enhanceTips(root?: ParentNode): void;
/** Shows and wires the copy button on code snippets. */
export function enhanceCopy(root?: ParentNode): void;
export function enhanceOutput(root?: ParentNode): void;
/** Clips long project structures under root and shows their Show more button. */
export function enhanceTrees(root?: ParentNode): void;
/** Points themed figures (light and dark copies) at the page's theme, and follows it when it changes. Returns how many. */
export function enhanceImages(root?: ParentNode): number;
/** Stamps data-fw-embed-theme="dark" or "light" on each .fw-embed from the page around it, and follows theme changes. */
export function enhanceThemes(root?: ParentNode): number;
/** Renames a repeated embed's scale switch so each copy switches on its own. */
export function enhanceScales(root?: ParentNode): void;
export function loadVegaEmbed(): Promise<NonNullable<Config['vegaEmbed']>>;
/** Light or dark from the page: markers, then background luminance, then color-scheme, then the OS. */
export function prefersDark(element: Element): boolean;
/** The nearest background behind an element that is at least half opaque, as [r, g, b, alpha], or null. */
export function pageBackground(element: Element): [number, number, number, number] | null;
/** A vega loader that rejects every load and sanitize call. */
export const blockingLoader: Readonly<{ load(): Promise<never>; sanitize(): Promise<never>; http(): Promise<never>; file(): Promise<never>; options: object }>;
/** True when the specification has a string `url` property anywhere. */
export function referencesUrl(spec: unknown): boolean;
/** A copy of the specification without `usermeta`, or null when it references a URL. */
export function chartSpec(spec: unknown): Record<string, unknown> | null;
/** The vega-embed options the bundle uses: blocking loader, AST interpreter, no actions, text tooltips. */
export function chartOptions(container: Element, theme?: { dark: boolean; config: Record<string, unknown> }): Record<string, unknown>;
/** [r, g, b, alpha] for a CSS color, or null. */
export function parseColor(value: string): [number, number, number, number] | null;
export function responsiveSpec(spec: Record<string, unknown>): Record<string, unknown>;
export function chartTheme(container: Element): { dark: boolean; background: string | null; config: Record<string, unknown> };
/** The spec as drawn: responsive, and on a dark page with literal greys in the text color. */
export function themedSpec(spec: Record<string, unknown>, theme: { dark: boolean; background?: string | null; config: Record<string, unknown> }): Record<string, unknown>;
/** A copy of a Vega-Lite spec for a dark page: literal grey, black, and white mark colors are mixed from the background toward the foreground, or, without a background, become the foreground at the matching opacity. */
export function darkLiteralColors(spec: Record<string, unknown>, foreground: string | [number, number, number, number?], options?: { config?: boolean; background?: string | [number, number, number, number?] | null }): Record<string, unknown>;
/** The color a literal grey becomes on a dark page whose text is `foreground` and background `background`, or the value unchanged. */
export function darkGrey(value: string, foreground: string | [number, number, number, number?], background?: string | [number, number, number, number?] | null): string;
/** The level (0-255) and alpha of a CSS color whose red, green, and blue are equal, or null. */
export function greyLevel(value: string): { level: number; alpha: number } | null;
export interface FacetLayout { view: Record<string, unknown>; panel: Record<string, unknown>; wrap: boolean; columns: number; count: number | null; spacing: number; encoded: boolean }
export interface FitPlan { columns: number; panel: number; height: number }
/** Sizing constants for fitted facets: estimated overhead, spacing, minimum panel width, aspect, and height bounds. */
export const FIT: Readonly<{ overhead: number; spacing: number; minPanel: number; aspect: number; minHeight: number; maxHeight: number; floor: number }>;
/** The one facet a Vega-Lite spec can fit to its container, or null when it keeps its own size. */
export function facetLayout(spec: Record<string, unknown>): FacetLayout | null;
/** Columns, panel width, and panel height for a container width. */
export function fitPlan(layout: FacetLayout, width: number, overhead?: number): FitPlan;
/** Panel height for a panel width: FIT.aspect times the width, within FIT.minHeight and FIT.maxHeight. */
export function heightFor(panel: number): number;
/** A copy of the spec with the planned panel size and columns. */
export function fittedSpec(spec: Record<string, unknown>, layout: FacetLayout, plan: FitPlan): Record<string, unknown>;
/** Draws with vegaEmbed, sizing a facet to `width`, measuring, and correcting once. The result has `fitted` when it fit. */
export function fitChart(vegaEmbed: (element: Element, spec: Record<string, unknown>, options: Record<string, unknown>) => Promise<any>, element: Element, spec: Record<string, unknown>, options: Record<string, unknown>, width: number): Promise<any>;
export function textTooltip(owner?: Element | null): (handler: unknown, event: MouseEvent | null, item: unknown, value: unknown) => void;
export function defineElement(name?: string): boolean;
/** Opens closed .fw-embed__details before printing and closes them afterward. */
export function expandDetailsForPrint(): void;
export class FrameworkArtifactElement extends HTMLElement {
    load(): Promise<void>;
}
export class EmbedError extends Error {
    code: 'not_allowed' | 'http' | 'invalid' | 'vega' | 'blocked';
}
