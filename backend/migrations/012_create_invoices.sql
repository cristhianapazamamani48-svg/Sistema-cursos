CREATE TABLE IF NOT EXISTS invoices (
  id             BIGSERIAL PRIMARY KEY,
  order_id       BIGINT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  issued_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  status         TEXT NOT NULL DEFAULT 'emitida' CHECK (status IN ('emitida', 'anulada')),
  file_url       TEXT NOT NULL,
  needs_review   BOOLEAN NOT NULL DEFAULT false,
  voided_by      BIGINT REFERENCES users(id),
  void_reason    TEXT,
  voided_at      TIMESTAMPTZ,
  created_by     BIGINT REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_needs_review ON invoices(needs_review) WHERE needs_review = true;
