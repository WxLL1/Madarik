-- Supports Better Auth database rate-limit pruning queries filtering on "lastRequest".
create index if not exists rate_limit_last_request_idx
  on public."rateLimit" ("lastRequest");
