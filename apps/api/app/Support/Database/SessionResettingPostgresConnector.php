<?php

namespace App\Support\Database;

use Illuminate\Database\Connectors\PostgresConnector;
use PDO;
use Throwable;

/**
 * Postgres connector that makes persistent connections (`DB_PERSISTENT=true`) safe to reuse (PERF-09).
 *
 * With `PDO::ATTR_PERSISTENT` a php-fpm worker keeps the physical session open across requests (and across
 * `DB::purge()` / `DB::reconnect()` in the same request: the pool key is DSN + credentials). That session still
 * carries whatever the previous user of it left behind: an open or aborted transaction, `SET` session settings,
 * session advisory locks, temp tables, prepared statements, LISTEN registrations. Measured on PHP 8.4: PDO rolls
 * back a transaction when the PDO object is freed, but settings and advisory locks survive.
 *
 * So before the parent connector applies this connection's own settings (search_path, timezone, isolation level),
 * a reused session is returned to a clean state:
 *   1. `ROLLBACK` if a transaction is still open (checked client-side, no round trip); DISCARD ALL refuses to run
 *      inside a transaction, and `SET search_path` inside an inherited transaction would be undone by its rollback.
 *   2. `DISCARD ALL` (one round trip): RESET ALL, unlock all advisory locks, drop temp tables, deallocate prepared
 *      statements, UNLISTEN, close cursors. It is what pgbouncer runs between clients.
 * The parent then always sets `search_path` explicitly, so the tenant connection only ever sees the schema the
 * current request configured, and the control connection only ever `public`.
 *
 * Non-persistent connections are brand new sessions and are left exactly as before (no extra round trip).
 */
class SessionResettingPostgresConnector extends PostgresConnector
{
    public function createConnection($dsn, array $config, array $options)
    {
        $pdo = parent::createConnection($dsn, $config, $options);

        if (empty($options[PDO::ATTR_PERSISTENT])) {
            return $pdo;
        }

        try {
            $this->resetSession($pdo);
        } catch (Throwable $e) {
            // A pooled socket the server already closed (restart, idle timeout) only fails on first use. PDO's
            // liveness check reopens it on the next connect, so retry once; anything else is a real error.
            if (! $this->causedByLostConnection($e)) {
                throw $e;
            }

            unset($pdo);
            $pdo = $this->createPdoConnection($dsn, $config['username'] ?? null, $config['password'] ?? null, $options);
            $this->resetSession($pdo);
        }

        return $pdo;
    }

    private function resetSession(PDO $pdo): void
    {
        if ($pdo->inTransaction()) {
            $pdo->exec('ROLLBACK');
        }

        $pdo->exec('DISCARD ALL');
    }
}
