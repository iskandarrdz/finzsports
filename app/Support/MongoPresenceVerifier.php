<?php

namespace App\Support;

use MongoDB\Laravel\Validation\DatabasePresenceVerifier;

/**
 * `unique` / `exists` validation against MongoDB, case-insensitive like the old MySQL collation.
 * Laravel passes the ignored ID of Rule::unique()->ignore() as a string ("25"), but our IDs are
 * stored as numbers, so numeric IDs are compared as integers.
 */
class MongoPresenceVerifier extends DatabasePresenceVerifier
{
    public function getCount($collection, $column, $value, $excludeId = null, $idColumn = null, array $extra = [])
    {
        if (is_string($excludeId) && ctype_digit($excludeId)) {
            $excludeId = (int) $excludeId;
        }

        return parent::getCount($collection, $column, $value, $excludeId, $idColumn, $extra);
    }
}
