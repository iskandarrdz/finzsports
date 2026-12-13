<?php

namespace Tests\Support;

use RuntimeException;

class LocalTestDatabase
{
    /** Tests wipe the database, so refuse anything but finz_test on this computer. */
    public static function assert(): void
    {
        $dsn = (string) config('database.connections.mongodb.dsn');
        $name = config('database.connections.mongodb.database');

        if (! str_starts_with($dsn, 'mongodb://127.0.0.1:') || $name !== 'finz_test' || config('database.default') !== 'mongodb') {
            throw new RuntimeException('Refusing to run: tests need the local finz_test database (see phpunit.xml).');
        }
    }
}
