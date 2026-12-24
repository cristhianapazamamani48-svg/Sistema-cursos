CREATE TABLE IF NOT EXISTS refunds (
  id          BIGSERIAL PRIMARY KEY,
  order_id    BIGINT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  user_id     BIGINT NOT NULL REFERENCES users(id),
  course_id   BIGINT NOT NULL REFERENCES courses(id),
  amount      NUMERIC(10, 2) NOT NULL,
  currency    TEXT NOT NULL DEFAULT 'BOB',
  reason      TEXT NOT NULL,
  refunded_by BIGINT NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refunds_user_id ON refunds(user_id);
CREATE INDEX IF NOT EXISTS idx_refunds_course_id ON refunds(course_id);
