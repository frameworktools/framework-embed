# Framework Embed 0.14.2 audit

Reviewed commit `2010764` on 2026-12-12. This report covers rendering, fetching, caching, stored copies, browser behavior, CMS integration, and packaging. The highest priorities are preserving editorial changes and honoring removals. The findings below describe that baseline. The working tree includes the following fixes.

## Remediation

| Findings | Changes and regression coverage |
|---|---|
| 1, 2 | WordPress uses a conditional update and retries conflicts. Drupal checks translations and reloads current content under a database row lock for SQL storage. Statamic rereads file-backed entries and checks for changes before saving. See the [WordPress HTTP check](wordpress/tests/e2e/check.php), [Drupal kernel tests](drupal/tests/src/Kernel/FrameworkEmbedKernelTest.php), and [Statamic entry tests](statamic/tests/StoredTest.php). |
| 3, 10 | Source changes restore the original fallback and cancel superseded loads. Weak references and chart cleanup release old views. [Lifecycle tests](js/test/browser.test.js) cover moves, removal, replacement, and delayed responses. |
| 4, 12 | The editor discards pending and late refreshes after URL changes. WordPress and Drupal offer the newest version even when the snapshot was current at publication. See the [editor harness](js/test/wordpress-editor.test.js) and [widget checks](drupal/tests/e2e/check.php). |
| 5, 6, 7 | The PHP client uses a portable default cache key. Both transports preserve repeated directives. Ingestion checks required document fields, and new stored copies require a versioned endpoint. See the [client](php/tests/ClientTest.php), [URL](php/tests/UrlMatcherTest.php), and [browser fetch](js/test/url.test.js) tests. |
| 8, 9 | All CMS integrations use shared helpers for [version removal](php/src/ArtifactUrl.php) and [script selection](php/src/Assets.php). |
| 11 | Drupal cron and the post-response callback share a generation token and a lock. [Kernel coverage](drupal/tests/src/Kernel/FrameworkEmbedKernelTest.php) includes a 404 and an expired successful fetch. |
| 13, 14 | A [TypeScript consumer](js/test/public-api.ts) checks the declarations. [Boundary tests](php/tests/FixturesTest.php) check the shortest decimal representation. |

**Post-fix verification.** The main run passed 837 checks across JavaScript (425), PHP (192), WordPress (49 unit and 61 Playground), Drupal (25 unit, 17 kernel, 42 HTTP), and Statamic 6 (26 Testbench). The same 26 Statamic tests also passed on 5.74.8. The TypeScript compilation and bundle comparisons passed. Both PHP transports returned zero cache lifetime for repeated directives in either order. All 2,098 powers of two matched JavaScript at PHP serialize_precision settings −1 and 14.

**Scope.** Concurrent edits were simulated during requests. Statamic checks the file again immediately before saving, but its file API does not provide an atomic conditional write. The WordPress conditional write explicitly clears the post cache and calls the after-insert hook. Plugins that rely on other save hooks should be checked during deployment. Browser behavior was tested in happy-dom and an editor harness. Statamic coverage used Testbench, without a live control panel.

## Original findings

## High priority

### 1. Takedown can overwrite newer editorial work

[WordPress read and rewrite](wordpress/includes/class-stored.php#L217) · [save](wordpress/includes/class-stored.php#L279) · [Drupal](drupal/src/Takedown.php#L75) · [Statamic](statamic/src/Commands/Takedown.php#L37)

**Reproduced with WordPress test doubles.** The job reads the entire post, waits for remote checks, then writes the original block tree with the removed document cleared. I changed an unrelated paragraph from “old” to “edited” inside the fixture fetcher and returned 410. The job reported one removal and wrote “old” back. It also ignores the return value from `wp_update_post`. Drupal and Statamic likewise save previously loaded entities after network requests. Their handling of concurrent saves needs separate integration coverage.

Gather verdicts first. Apply them only to matching pins in the latest content, with a revision or conditional write guard. Retry conflicts and count only successful saves. Test both unrelated edits and a replacement of the embed during a check.

### 2. Drupal leaves removed artifacts online in translations

[Entity traversal](drupal/src/Takedown.php#L75)

**Reproduced in Drupal Kernel.** On a multilingual entity with a translatable field, I put a live artifact in English and a different, now removed artifact in French. The job reported one check and zero removals. The reloaded French document remained intact. The query finds the entity, but the loop reads only the default translation.

Visit each translation for translatable fields, process shared fields once, and keep the existing verdict deduplication. Test a translation-only document as well as mixed results across languages.

### 3. A changed web component can display the wrong artifact after a 410

[Connection and attribute handling](js/src/browser.js#L711) · [load](js/src/browser.js#L750)

**Reproduced against the built module in happy-dom.** Load A, then change `src` to B. When B returns 410 the state becomes `gone` while A stays visible. Errors and removing the attribute also leave A in place. Changing the source while detached is worse. Reattaching skips B entirely because the state still says `ready`.

Keep the original fallback separately, invalidate the prior render on source changes, and associate readiness and pending requests with the current source. Test connected and detached replacement, rejection, deletion, and out-of-order responses.

### 4. WordPress can save A’s document under B’s URL

[Pending refresh](wordpress/blocks/artifact/index.js#L135) · [confirmation](wordpress/blocks/artifact/index.js#L199) · [Change URL](wordpress/blocks/artifact/index.js#L239)

**Reproduced in a JavaScript harness with stubbed WordPress hooks.** Fetch A again, leave the confirmation open, select Change URL, insert B, then accept the old confirmation. The block ends up with B’s URL and A’s document and pin. A late response can also repopulate pending state after a reset.

Clear pending state when changing or inserting a URL. Associate each request and confirmation with a source and generation. Reject stale results even if the user switches back to the same URL.

## Medium priority

### 5. The default PHP cache key breaks strict PSR-16 implementations

[Client defaults](php/src/Client.php#L34) · [cache lookup](php/src/Client.php#L88) · [adapter](php/src/Psr16Cache.php#L13)

**Reproduced with Symfony Cache 8.2.** Wrap Symfony’s PSR-16 cache backed by ArrayAdapter in this package’s Psr16Cache and resolve an allowed URL. The first lookup throws because `framework-embed:` contains a reserved colon. No fetch runs. Use a portable prefix such as `framework_embed_` and test a strict adapter on miss, hit, and deletion. Passing that prefix explicitly works today.

### 6. Repeated Cache-Control fields can discard no-store

[cURL](php/src/Http/StreamFetcher.php#L40) · [streams](php/src/Http/StreamFetcher.php#L100) · [normalization](php/src/Http/Response.php#L17)

**Reproduced with a local HTTP fixture.** Send separate Cache-Control fields containing `no-store` and then `max-age=300`. Both transports kept only the latter and returned a TTL of 300 seconds. Response normalization can also overwrite differently capitalized keys. Combine repeated cache directives case-insensitively within the final response and test both orders. Reset accumulated headers at each new HTTP status line.

### 7. Incomplete responses can replace valid stored copies

[Schema](spec/embed.schema.json#L7) · [PHP decoder](php/src/Document.php#L19) · [JavaScript fetch](js/src/browser.js#L52) · [WordPress storage](wordpress/includes/class-stored.php#L152) · [Statamic storage](statamic/src/Embedder.php#L145) · [Drupal widget](drupal/src/Plugin/Field/FieldWidget/FrameworkArtifactWidget.php#L145)

**Reproduced through the WordPress editor fetch with a stub response.** A 200 containing only the schema identifier succeeded with an Untitled card and an empty pin. Both fetch paths accept the identifier alone even though the schema also requires kind and URL. The storage paths additionally accept unversioned embed endpoints as pins. Fetch again can consequently retrieve a different version.

Validate the required envelope at ingestion while retaining fallback cards for unknown kinds. Require a versioned, allowed pin for same-version operations or explicitly mark the copy unpinned. Test that an invalid refresh preserves a good copy.

### 8. Use newest version loses the snippet output preference

[WordPress](wordpress/includes/class-stored.php#L113) · [Drupal](drupal/src/Embedder.php#L148) · [Statamic](statamic/src/Embedder.php#L109) · [URL contract](SPEC.md#L746)

**Reproduced in WordPress and Statamic, confirmed by inspection in Drupal.** A pin ending in `/artifacts/demo/versions/2?output=none` becomes `/artifacts/demo`. Output starts visible after refreshing. The key and named paths also lose this option. Short links preserve it. Move version removal into the shared PHP URL implementation and test every accepted route. The option controls initial visibility only.

### 9. Duplicate coefficient switches interfere across CMS embeds

[Switch markup](php/src/Renderer.php#L1214) · [browser fixup](js/src/browser.js#L147) · [WordPress](wordpress/includes/class-plugin.php#L290) · [Drupal](drupal/src/Embedder.php#L316) · [Statamic](statamic/src/Embedder.php#L309)

**Reproduced the missing script in WordPress and Statamic.** Render the r-glm-logit fixture twice on a page with no other interactive artifacts. WordPress queued only CSS and Statamic’s conditional script flag stayed false. Drupal uses the same checks. Both switches share a radio name, so choosing a scale in one can deselect the other. The script that renames duplicate groups never runs.

Include `fw-embed__scales` in a shared script requirement check, or generate unique names per rendered instance. Test duplicate models without variable tips on an otherwise empty page.

### 10. Detached figures and charts accumulate until a theme change

[Mount](js/src/browser.js#L58) · [registries and cleanup](js/src/browser.js#L530) · [disconnect](js/src/browser.js#L729)

**Code review.** Every mount registers a strong reference to its figure. Replacing the markup or removing the component does not unregister it. The cleanup pass runs on theme changes, which may never occur. Chart views can retain listeners and tooltips as well. Add explicit teardown before replacement and on permanent removal, cancel pending draws, and verify with a spy that each retired Vega view is finalized once. Preserve reconnect behavior when an element is moved.

### 11. Drupal cron repeats completed background work

[Scheduling](drupal/src/Embedder.php#L222) · [worker](drupal/src/Plugin/QueueWorker/RefreshWorker.php#L37)

**Reproduced in Drupal Kernel.** Render a missing URL, run the post-response callback, then run cron immediately. The fixture request count rose from one to two despite the one-hour gone record. The callback leaves its queue item behind and the worker recognizes only fresh positive entries. Expired successes and uncacheable responses can also cause redundant requests.

Give queued work a generation identifier and consume only outstanding generations. Test completed 404s, expired results, and requests that terminate before the callback.

## Lower priority and contract gaps

### 12. The newest-version control relies on an old snapshot

[WordPress](wordpress/blocks/artifact/index.js#L163) · [Drupal](drupal/src/Plugin/Field/FieldWidget/FrameworkArtifactWidget.php#L65)

**Code review.** Save version 1 when it is current, publish version 2, then reopen the editor. Both controls still compare the stored 1 against 1. The routine takedown check does not update that metadata. An editor may need to refresh and save the old version before discovering the new one. Offer an explicit check or always allow fetching the newest version with confirmation.

### 13. The TypeScript declarations omit runtime API values

[Types](js/index.d.ts#L23) · [exports](js/src/index.js#L2) · [matcher](js/src/url.js#L82)

**Reproduced against the built module.** Matching `https://framework.pub/go/abcd` returns type `go`, absent from the union. The module also exports DATA_PLACES and RESULT_PLACES with values 3 and 2, absent from the declarations. Add a TypeScript consumer test covering short links and named imports.

### 14. Numeric output diverges at binary rounding boundaries

[PHP digit selection](php/src/Format.php#L38) · [JavaScript digit selection](js/src/format.js#L24)

**Reproduced by comparing all 2,098 finite nonzero powers of two from exponent −1074 through 1023.** There were 46 spelling differences. For 2⁻²⁴ PHP emits `5.9604644775390625e-8` and JavaScript emits `5.960464477539063e-8`. Both round-trip to the same double. The discrepancy affects byte parity in chart JSON and exact-value titles. PHP tries only one rounded candidate at each precision. Include adjacent candidates or use a shortest-round-trip conversion and add boundary fixtures.

## Original verification and limits

All 815 existing tests and end-to-end checks passed. The additional probes above were separate from the existing suites.

| Check | Passed |
|---|---:|
| JavaScript Vitest | 417 |
| PHP core | 186 |
| WordPress unit | 47 |
| Drupal unit | 25 |
| Statamic Testbench | 25 |
| Drupal Kernel | 14 |
| WordPress Playground | 60 |
| Drupal end-to-end | 41 |

PHPUnit suites ran serially on PHP 8.4.25. JavaScript ran on Node 22.24.0. The Drupal checks used an isolated Drupal 11 Composer project and SQLite. Statamic ran on 6.44.3. The WordPress build verified bundled Vega hashes. A fresh JavaScript build matched the committed PHP and Drupal assets byte for byte.

The CMS end-to-end checks used fixture responses. Browser probes used happy-dom and an editor harness. This audit did not exercise a live Framework Cloud deployment, a real interactive browser, every supported runtime version, or concurrent production editors. The custom probes were temporary and have not been added to the test suites.
