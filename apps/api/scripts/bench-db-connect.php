<?php

/**
 * Dev tool (PERF-09): what one (re)connect of the `tenant` connection costs with DB_PERSISTENT off vs on, on the
 * database configured in .env (read-only: it runs only `select 1`).
 *
 *   php scripts/bench-db-connect.php [--n=200]
 *
 * Each iteration is what a request does: DB::purge('tenant'), then the first query, which connects (fresh PDO, or
 * the pooled session plus ROLLBACK-if-needed + DISCARD ALL), sets search_path, and runs `select 1`.
 * The result only describes THIS host: a remote TLS database (Neon) saves far more per connect than localhost.
 */

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$n = max(1, (int) (getopt('', ['n::'])['n'] ?? 200));

$run = function (bool $persistent) use ($n): array {
    config([
        'database.connections.tenant.options' => $persistent ? [PDO::ATTR_PERSISTENT => true] : [],
        'database.connections.tenant.application_name' => 'lms-bench-'.($persistent ? 'persistent' : 'fresh'),
    ]);
    DB::purge('tenant');
    DB::connection('tenant')->select('select 1'); // warm up (opens the pooled session once)

    $times = [];
    for ($i = 0; $i < $n; $i++) {
        $start = hrtime(true);
        DB::purge('tenant');
        DB::connection('tenant')->select('select 1');
        $times[] = (hrtime(true) - $start) / 1e6;
    }
    DB::purge('tenant');
    sort($times);

    return [
        'avg' => array_sum($times) / $n,
        'p50' => $times[intdiv($n, 2)],
        'p95' => $times[min($n - 1, (int) floor($n * 0.95))],
    ];
};

$host = (string) (config('database.connections.tenant.host') ?: 'DB_URL');
printf("tenant connection host: %s, iterations: %d\n", $host, $n);
foreach (['DB_PERSISTENT=false' => false, 'DB_PERSISTENT=true ' => true] as $label => $persistent) {
    $r = $run($persistent);
    printf("%s  avg %.2f ms  p50 %.2f ms  p95 %.2f ms  (connect + search_path + select 1)\n", $label, $r['avg'], $r['p50'], $r['p95']);
}
