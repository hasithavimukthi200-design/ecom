<?php
declare(strict_types=1);

/**
 * LUMIERE SOFT Ecom - InfinityFree Configuration
 *
 * Storage modes:
 * - 'auto'  : Uses MySQL automatically when db_host & db_name are set;
 *             otherwise stores data safely in htdocs/data/ (JSON + Excel).
 * - 'mysql' : Force MySQL database (recommended for InfinityFree).
 * - 'file'  : Force folder-based JSON + Excel storage inside htdocs/data/.
 */
return [
    'storage'  => 'auto',

    // InfinityFree MySQL Details (from InfinityFree Client Area / VistaPanel -> MySQL Databases)
    'db_host'  => '', // e.g. sqlXXX.infinityfree.com
    'db_port'  => '3306',
    'db_name'  => '', // e.g. if0_12345678_ecom
    'db_user'  => '', // e.g. if0_12345678
    'db_pass'  => '',

    // Folder used for 'file' mode and local temporary/backup cache
    'data_dir' => __DIR__ . '/data',

    'timezone' => 'Asia/Colombo',
];
