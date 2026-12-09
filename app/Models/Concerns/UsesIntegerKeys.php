<?php

namespace App\Models\Concerns;

use Illuminate\Support\Facades\DB;
use MongoDB\Operation\FindOneAndUpdate;

/**
 * Keeps the app's numeric IDs (bookingID, userID, ...) on MongoDB documents.
 *
 * MongoDB has no auto-increment, so a new document takes the next number from the `counters`
 * collection ({_id: <collection>, seq: <last id>}). Like MySQL AUTO_INCREMENT, a rolled-back
 * insert leaves a gap. The document's own `_id` (ObjectId) is internal and hidden from JSON.
 */
trait UsesIntegerKeys
{
    public function initializeUsesIntegerKeys(): void
    {
        $this->incrementing = false;
        $this->keyType = 'int';
        $this->hidden = array_values(array_unique([...$this->hidden, '_id', 'id', 'lockVersion']));
        $this->casts = [$this->getKeyName() => 'integer'] + $this->casts;
    }

    public static function bootUsesIntegerKeys(): void
    {
        static::creating(function ($model) {
            if ($model->getKey() === null) {
                $model->setAttribute($model->getKeyName(), static::nextId($model->getTable()));
            }
        });
    }

    /** Atomically reserves the next ID for a collection (runs outside any transaction on purpose). */
    public static function nextId(string $collection): int
    {
        $counter = DB::connection('mongodb')->getDatabase()->selectCollection('counters')->findOneAndUpdate(
            ['_id' => $collection],
            ['$inc' => ['seq' => 1]],
            ['upsert' => true, 'returnDocument' => FindOneAndUpdate::RETURN_DOCUMENT_AFTER],
        );

        return (int) $counter['seq'];
    }

    /**
     * MongoDB's stand-in for SELECT ... FOR UPDATE inside a transaction: writing to the document
     * makes any other transaction that writes it conflict and retry, so read-check-write
     * sequences (stock, points, player counts, court holds) can't interleave.
     */
    public static function lockForWrite(int $id): void
    {
        static::query()->getQuery()->where((new static)->getKeyName(), $id)->increment('lockVersion');
    }
}
