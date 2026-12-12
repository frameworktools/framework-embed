<?php

declare(strict_types=1);

namespace FrameworkCloud\StatamicEmbed\Commands;

use Framework\Embed\EmbedException;
use FrameworkCloud\StatamicEmbed\Actions\FetchArtifactsAgain;
use FrameworkCloud\StatamicEmbed\Embedder;
use Illuminate\Console\Command;
use Statamic\Facades\Entry;
use Statamic\Facades\Stache;
use Statamic\Stache\Repositories\EntryRepository;

/**
 * Removes stored copies whose artifact the server reports gone. Only a 404 or
 * 410 removes a copy; timeouts, 5xx answers, and hosts no longer allowed
 * leave it. The field keeps its URL and renders a link. Scheduled daily when
 * framework-embed.takedown is on (the default).
 */
class Takedown extends Command
{
    protected $signature = 'framework-embed:takedown {--force : Run even when the takedown check is disabled}';

    protected $description = 'Remove stored Framework artifacts when the server returns 404 or 410';

    public function handle(): int
    {
        if (! config('framework-embed.takedown', true) && ! $this->option('force')) {
            $this->line('The takedown check is disabled (framework-embed.takedown).');

            return self::SUCCESS;
        }
        $embedder = app(Embedder::class);
        $verdicts = [];
        $checked = 0;
        $removed = 0;
        foreach (Entry::all() as $entry) {
            $gone = [];
            foreach (FetchArtifactsAgain::artifactFields($entry) as $handle) {
                $value = $entry->get($handle);
                if (empty($value['document'])) {
                    continue;
                }
                $target = (string) (($value['embed_url'] ?? null) ?: ($value['url'] ?? ''));
                if (! $embedder->isArtifactUrl($target)) {
                    continue;
                }
                if (! isset($verdicts[$target])) {
                    $checked++;
                    try {
                        $verdicts[$target] = $embedder->request($target)['doc'] === null ? 'gone' : 'ok';
                    } catch (EmbedException) {
                        $verdicts[$target] = 'unknown';
                    }
                }
                if ($verdicts[$target] === 'gone') {
                    $gone[$handle] = $value;
                }
            }
            if ($gone === []) {
                continue;
            }

            // A long-running command may have a cached entry even after an
            // editor saved on disk. Rebuild from the current file in that case.
            $current = Entry::find($entry->id());
            if (! $current) {
                continue;
            }
            $path = Entry::getFacadeRoot() instanceof EntryRepository ? $current->initialPath() : null;
            if ($path) {
                if (! is_file($path) || ($contents = file_get_contents($path)) === false) {
                    continue;
                }
                $store = Stache::store('entries')->store($current->collectionHandle());
                $current = $store->makeItemFromFile($path, $contents);
                if ($current->id() !== $entry->id()) {
                    continue;
                }
            }

            $changes = [];
            foreach ($gone as $handle => $snapshot) {
                if ($current->get($handle) === $snapshot) {
                    $changes[$handle] = ['document' => null, 'removed' => true] + $snapshot;
                }
            }
            if ($changes === [] || ($path && (! is_file($path) || file_get_contents($path) !== $contents))) {
                continue;
            }
            if ($current->merge($changes)->save()) {
                $removed += count($changes);
            }
        }
        $this->line(json_encode(['checked' => $checked, 'removed' => $removed]));

        return self::SUCCESS;
    }
}
