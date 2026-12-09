<?php

namespace App\Support;

use Closure;
use Illuminate\Support\Facades\DB;

class Mongo
{
    /** Callbacks waiting for the open transaction to commit (see afterCommit()). */
    private static array $afterCommit = [];

    /**
     * Runs the callback in a MongoDB transaction. MongoDB can't nest transactions, so a call made
     * while one is already open just joins it (e.g. reserving a court inside match creation).
     * Write conflicts with a concurrent transaction are retried from the start.
     */
    public static function transaction(Closure $callback): mixed
    {
        $connection = DB::connection('mongodb');

        if (self::inTransaction()) {
            return $callback();
        }

        try {
            $result = $connection->transaction(function () use ($callback) {
                self::$afterCommit = []; // a retried attempt starts clean
                return $callback();
            }, 5);
        } catch (\Throwable $e) {
            self::$afterCommit = []; // rolled back: nothing it scheduled may run
            throw $e;
        }

        $callbacks = self::$afterCommit;
        self::$afterCommit = [];
        foreach ($callbacks as $run) {
            $run();
        }

        return $result;
    }

    /**
     * Runs the callback once the current transaction has committed (or right away if none is open).
     * Used for side effects such as emails, which must never go out for work that was rolled back.
     */
    public static function afterCommit(Closure $callback): void
    {
        if (self::inTransaction()) {
            self::$afterCommit[] = $callback;
        } else {
            $callback();
        }
    }

    private static function inTransaction(): bool
    {
        return (bool) DB::connection('mongodb')->getSession()?->isInTransaction();
    }
}
