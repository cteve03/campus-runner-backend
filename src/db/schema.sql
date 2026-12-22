-- 橙风跑腿 · 实验五数据库结构（SQLite，逻辑设计可直接迁移到 MySQL）
-- 时间字段统一保存 ISO 8601 字符串（UTC），金额以“分”保存，避免浮点误差。

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  openid TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  student_no TEXT NOT NULL DEFAULT '',
  college TEXT NOT NULL DEFAULT '',
  avatar_emoji TEXT NOT NULL DEFAULT '🙂',
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'RUNNER', 'ADMIN')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_no TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('PARCEL', 'BUY', 'DELIVER', 'OTHER')),
  title TEXT NOT NULL,
  pickup TEXT NOT NULL,
  destination TEXT NOT NULL,
  reward_cents INTEGER NOT NULL CHECK (reward_cents BETWEEN 50 AND 20000),
  note TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'ONGOING', 'COMPLETED', 'CANCELLED')),
  publisher_id TEXT NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  runner_id TEXT REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  accepted_at TEXT,
  completed_at TEXT,
  cancelled_at TEXT,
  CHECK (runner_id IS NULL OR runner_id <> publisher_id),
  CHECK (
    (status = 'PENDING' AND runner_id IS NULL AND accepted_at IS NULL AND completed_at IS NULL AND cancelled_at IS NULL)
    OR (status = 'ONGOING' AND runner_id IS NOT NULL AND accepted_at IS NOT NULL AND completed_at IS NULL AND cancelled_at IS NULL)
    OR (status = 'COMPLETED' AND runner_id IS NOT NULL AND accepted_at IS NOT NULL AND completed_at IS NOT NULL AND cancelled_at IS NULL)
    OR (status = 'CANCELLED' AND runner_id IS NULL AND accepted_at IS NULL AND completed_at IS NULL AND cancelled_at IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS order_images (
  order_id TEXT NOT NULL REFERENCES orders(id) ON UPDATE CASCADE ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 2),
  path TEXT NOT NULL,
  PRIMARY KEY (order_id, position)
);

CREATE TABLE IF NOT EXISTS take_records (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON UPDATE CASCADE ON DELETE CASCADE,
  taker_id TEXT NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  taken_at TEXT NOT NULL,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON UPDATE CASCADE ON DELETE CASCADE,
  reviewer_id TEXT NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE (order_id, reviewer_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON UPDATE CASCADE ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('ORDER_ACCEPTED', 'ORDER_COMPLETED', 'ORDER_REVIEWED')),
  text TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  path TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  created_at TEXT NOT NULL
);

-- 高频查询：状态筛选 + 时间排序、我发布的、我接的。
CREATE INDEX IF NOT EXISTS idx_orders_status_created
  ON orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_publisher_created
  ON orders (publisher_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_runner_created
  ON orders (runner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created
  ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_take_records_taker
  ON take_records (taker_id, taken_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_order
  ON reviews (order_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications (user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_uploads_owner
  ON uploads (owner_id, created_at DESC);

PRAGMA user_version = 1;
