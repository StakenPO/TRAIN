CREATE TABLE IF NOT EXISTS subs (
  id TEXT PRIMARY KEY,   -- первые 16 байт SHA-256 от адреса подписки
  sub TEXT NOT NULL,     -- {endpoint, keys:{p256dh, auth}}
  tz TEXT,               -- часовой пояс, например Europe/Berlin
  cfg TEXT,              -- {on, items:{key:{on,t}}, names:{key:name}, week:[название тренировки|null ×7]}
  day TEXT,              -- {date, done:[keys], off:[keys], train} — отметки за сегодня
  sent TEXT,             -- {date, keys} — что уже отправлено сегодня
  updated INTEGER
);
