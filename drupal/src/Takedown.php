<?php

declare(strict_types=1);

namespace Drupal\framework_embed;

use Drupal\Core\Config\ConfigFactoryInterface;
use Drupal\Core\Database\Connection;
use Drupal\Core\Entity\ContentEntityInterface;
use Drupal\Core\Entity\EntityFieldManagerInterface;
use Drupal\Core\Entity\EntityStorageInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Entity\RevisionLogInterface;
use Drupal\Core\Entity\Sql\SqlEntityStorageInterface;
use Drupal\Core\State\StateInterface;
use Framework\Embed\EmbedException;
use Psr\Log\LoggerInterface;

/**
 * Removes stored copies whose artifact the server reports gone.
 *
 * Runs once a day from cron when "Takedown check" is on (the default). Only
 * a 404 or 410 removes a copy; timeouts, 5xx answers, and hosts no longer
 * allowed leave it. The field keeps its URL and renders a link.
 */
final class Takedown {

  public const BATCH = 100;

  public function __construct(
    private readonly Embedder $embedder,
    private readonly EntityFieldManagerInterface $fieldManager,
    private readonly EntityTypeManagerInterface $entityTypeManager,
    private readonly ConfigFactoryInterface $configFactory,
    private readonly StateInterface $state,
    private readonly LoggerInterface $logger,
    private readonly Connection $database,
  ) {}

  public function enabled(): bool {
    return (bool) ($this->configFactory->get('framework_embed.settings')->get('takedown') ?? TRUE);
  }

  /**
   * Runs when the last run is a day old.
   */
  public function runIfDue(int $now): void {
    if ($this->enabled() && $now - (int) $this->state->get('framework_embed.takedown_last', 0) >= 86400) {
      $this->run();
      $this->state->set('framework_embed.takedown_last', $now);
    }
  }

  /**
   * Checks up to BATCH entities per field.
   *
   * @return array{checked: int, removed: int}
   */
  public function run(): array {
    $counts = ['checked' => 0, 'removed' => 0];
    if (!$this->enabled()) {
      return $counts;
    }
    $verdicts = [];
    foreach ($this->fieldManager->getFieldMapByFieldType('framework_artifact') as $entityTypeId => $fields) {
      $storage = $this->entityTypeManager->getStorage($entityTypeId);
      foreach (array_keys($fields) as $fieldName) {
        $cursorKey = "framework_embed.takedown_cursor.{$entityTypeId}.{$fieldName}";
        $cursor = (int) $this->state->get($cursorKey, 0);
        $idKey = $this->entityTypeManager->getDefinition($entityTypeId)->getKey('id');
        $ids = $storage->getQuery()
          ->accessCheck(FALSE)
          ->exists("{$fieldName}.document")
          ->condition($idKey, $cursor, '>')
          ->sort($idKey)
          ->range(0, self::BATCH)
          ->execute();
        $this->state->set($cursorKey, count($ids) < self::BATCH ? 0 : (int) end($ids));

        foreach ($storage->loadMultiple($ids) as $entity) {
          $gone = [];
          foreach ($this->copies($entity, $fieldName) as $item) {
            $target = (string) ($item->get('embed_url')->getValue() ?: $item->get('url')->getValue());
            if (!$this->embedder->isArtifactUrl($target)) {
              continue;
            }
            if (!isset($verdicts[$target])) {
              $counts['checked']++;
              try {
                $verdicts[$target] = $this->embedder->request($target)['doc'] === NULL ? 'gone' : 'ok';
              }
              catch (EmbedException) {
                $verdicts[$target] = 'unknown';
              }
            }
            if ($verdicts[$target] === 'gone') {
              $gone[$target] = TRUE;
            }
          }
          if (!$gone) {
            continue;
          }
          $removed = $this->removeGone($storage, $entity, $fieldName, $gone);
          if ($removed > 0) {
            $counts['removed'] += $removed;
            $this->logger->notice('Removed a stored Framework artifact from @type @id: the server reported it gone.', ['@type' => $entityTypeId, '@id' => $entity->id()]);
          }
        }
      }
    }

    return $counts;
  }

  /**
   * Yield each stored item once, including translation-specific copies.
   */
  private function copies(ContentEntityInterface $entity, string $fieldName): iterable {
    if (!$entity->hasField($fieldName)) {
      return;
    }
    $translations = $entity->getFieldDefinition($fieldName)->isTranslatable()
      ? array_keys($entity->getTranslationLanguages())
      : [$entity->language()->getId()];
    foreach ($translations as $langcode) {
      foreach ($entity->getTranslation($langcode)->get($fieldName) as $item) {
        if ((string) $item->document !== '') {
          yield $item;
        }
      }
    }
  }

  /**
   * Reload after remote checks, locking the SQL row only for the local update.
   */
  private function removeGone(EntityStorageInterface $storage, ContentEntityInterface $snapshot, string $fieldName, array $gone): int {
    if (!$storage instanceof SqlEntityStorageInterface) {
      return $this->updateCurrent($storage, $snapshot, $fieldName, $gone);
    }
    $transaction = $this->database->startTransaction();
    try {
      $type = $snapshot->getEntityType();
      $id = $type->getKey('id');
      $this->database->select($type->getBaseTable(), 'base')
        ->fields('base', [$id])
        ->condition($id, $snapshot->id())
        ->forUpdate()
        ->execute()->fetchField();
      $removed = $this->updateCurrent($storage, $snapshot, $fieldName, $gone);
    }
    catch (\Throwable $error) {
      $transaction->rollBack();
      throw $error;
    }
    // Older Drupal versions commit when the transaction leaves scope.
    if (method_exists($transaction, 'commitOrRelease')) {
      $transaction->commitOrRelease();
    }

    return $removed;
  }

  /**
   * Apply only verdicts that still match a current copy.
   */
  private function updateCurrent(EntityStorageInterface $storage, ContentEntityInterface $snapshot, string $fieldName, array $gone): int {
    $entity = $storage->loadUnchanged($snapshot->id());
    if (!$entity) {
      return 0;
    }
    $removed = 0;
    foreach ($this->copies($entity, $fieldName) as $item) {
      if (isset($gone[$item->embed_url ?: $item->url])) {
        $item->set('document', NULL);
        $item->set('removed', 1);
        $removed++;
      }
    }
    if (!$removed) {
      return 0;
    }
    if ($entity instanceof RevisionLogInterface && $entity->getEntityType()->isRevisionable()) {
      $entity->setNewRevision(TRUE);
      $entity->setRevisionLogMessage('Framework Embeds: removed stored artifact copy after the server returned 404 or 410.');
    }

    return $entity->save() ? $removed : 0;
  }

}
