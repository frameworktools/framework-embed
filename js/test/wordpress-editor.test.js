// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

// Run the unbundled block with just enough wp.element to preserve state between edits.
const source = readFileSync('../wordpress/blocks/artifact/index.js', 'utf8');
function editor(apiFetch) {
    let edit;
    let index;
    const state = [];
    const attributes = { url: 'https://framework.pub/d/a', document: '{"version":1,"latest_version":1}' };
    const wp = {
        apiFetch, blocks: { registerBlockType: (_, options) => { edit = options.edit; } },
        blockEditor: { useBlockProps: () => ({}) }, components: {}, i18n: { __: (s) => s, sprintf: (s) => s },
        element: {
            createElement: (_, props, ...children) => ({ props, children }),
            useRef: (value) => (state[index++] ??= { current: value }),
            useState(value) {
                const slot = index++;
                if (!(slot in state)) state[slot] = value;
                return [state[slot], (next) => { state[slot] = next; }];
            },
        },
    };
    Function('window', source)({ wp });
    return () => {
        index = 0;
        const controls = [];
        function walk(node) {
            if (!node?.children) return;
            if (node.props) controls.push({ ...node.props, children: node.children });
            node.children.forEach(walk);
        }
        walk(edit({ attributes: { ...attributes }, setAttributes: (changes) => Object.assign(attributes, changes) }));
        return controls;
    };
}

it.each([true, false])('discards old refreshes when changing the URL (already resolved %s)', async (resolved) => {
    let finish;
    const fetch = vi.fn().mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
        .mockResolvedValue({ document: '{"title":"B"}' });
    const render = editor(fetch);
    const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
    const complete = () => finish({ document: '{"title":"A"}' });
    const controls = render();
    expect(controls.some((p) => p.children?.includes('Use newest version'))).toBe(true);
    controls.find((p) => p.label === 'Fetch again').onClick();
    if (resolved) {
        complete();
        await flush();
        expect(render().some((p) => p.actions)).toBe(true);
    }
    render().find((p) => p.label === 'Change URL').onClick();
    render().find((p) => p.onSubmit).onSubmit('https://framework.pub/d/b');
    await flush();
    if (!resolved) complete();
    await flush();
    expect(render().some((p) => p.actions)).toBe(false);
    expect(render().find((p) => p.document)?.document).toBe('{"title":"B"}');
});
