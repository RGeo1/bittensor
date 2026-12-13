PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS tasks (
    task_id TEXT PRIMARY KEY,
    genesis_hash TEXT NOT NULL,
    netuid INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    type TEXT NOT NULL,
    ttl_seconds INTEGER NOT NULL,
    reward_xp INTEGER NOT NULL,
    sources_json TEXT NOT NULL,
    answer_json TEXT NOT NULL,
    published_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_netuid ON tasks(netuid, published_at DESC);

CREATE TABLE IF NOT EXISTS players (
    player_id TEXT PRIMARY KEY,
    nickname TEXT NOT NULL,
    avatar_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attempts (
    attempt_id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES tasks(task_id),
    player_id TEXT NOT NULL REFERENCES players(player_id),
    hotkey TEXT NOT NULL,
    status TEXT NOT NULL,
    accepted_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    current_run_id TEXT,
    draft_json TEXT,
    draft_hash TEXT,
    score INTEGER,
    checks_json TEXT NOT NULL DEFAULT '[]',
    receipt_id TEXT,
    error_json TEXT,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_attempts_task_player
    ON attempts(task_id, player_id, accepted_at DESC);

-- 同一 (task, player) 最多一个未结束的 attempt；并发领取只会成功一个。
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_attempt
    ON attempts(task_id, player_id)
    WHERE status IN ('accepted', 'running', 'no_evidence', 'review', 'validating');

CREATE TABLE IF NOT EXISTS runs (
    run_id TEXT PRIMARY KEY,
    attempt_id TEXT NOT NULL REFERENCES attempts(attempt_id),
    source_id TEXT NOT NULL,
    status TEXT NOT NULL,
    engine TEXT,
    draft_json TEXT,
    draft_hash TEXT,
    events_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_runs_attempt ON runs(attempt_id, created_at DESC);

CREATE TABLE IF NOT EXISTS receipts (
    receipt_id TEXT PRIMARY KEY,
    genesis_hash TEXT NOT NULL,
    netuid INTEGER NOT NULL,
    task_id TEXT NOT NULL REFERENCES tasks(task_id),
    attempt_id TEXT NOT NULL REFERENCES attempts(attempt_id),
    run_id TEXT NOT NULL,
    hotkey TEXT NOT NULL,
    miner_uid INTEGER NOT NULL,
    membership_block INTEGER NOT NULL,
    signature_verified INTEGER NOT NULL,
    engine TEXT NOT NULL,
    score INTEGER NOT NULL,
    passed INTEGER NOT NULL,
    xp_granted INTEGER NOT NULL,
    settlement TEXT NOT NULL,
    created_at TEXT NOT NULL,
    -- 同一 Miner 在同一任务只通过一次，重复提交返回原回执。
    UNIQUE (genesis_hash, netuid, task_id, hotkey)
);

CREATE INDEX IF NOT EXISTS idx_receipts_attempt ON receipts(attempt_id);

CREATE TABLE IF NOT EXISTS rewards (
    reward_id TEXT PRIMARY KEY,
    genesis_hash TEXT NOT NULL,
    netuid INTEGER NOT NULL,
    task_id TEXT NOT NULL,
    hotkey TEXT NOT NULL,
    player_id TEXT NOT NULL REFERENCES players(player_id),
    xp INTEGER NOT NULL,
    badge TEXT,
    receipt_id TEXT NOT NULL REFERENCES receipts(receipt_id),
    created_at TEXT NOT NULL,
    UNIQUE (genesis_hash, netuid, task_id, hotkey)
);

CREATE INDEX IF NOT EXISTS idx_rewards_player ON rewards(player_id, created_at);
