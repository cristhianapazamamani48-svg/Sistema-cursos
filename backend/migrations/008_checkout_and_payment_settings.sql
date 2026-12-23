ALTER TABLE orders ADD COLUMN IF NOT EXISTS billing_nit TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS billing_name TEXT;

CREATE TABLE IF NOT EXISTS payment_settings (
  id                     BIGSERIAL PRIMARY KEY,
  bank_name              TEXT NOT NULL DEFAULT 'Banco Nacional de Bolivia (BNB)',
  account_number         TEXT NOT NULL DEFAULT '1000-234567-89',
  account_holder         TEXT NOT NULL DEFAULT 'EducaSuite 360 S.R.L.',
  account_type           TEXT NOT NULL DEFAULT 'Caja de Ahorros (BOB)',
  qr_image_url           TEXT,
  payment_deadline_hours INTEGER NOT NULL DEFAULT 48,
  instructions           TEXT NOT NULL DEFAULT 'Realiza la transferencia o escanea el código QR por el monto exacto y sube tu comprobante para activar tu inscripción.',
  updated_by             BIGINT REFERENCES users(id),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO payment_settings (
  bank_name,
  account_number,
  account_holder,
  account_type,
  qr_image_url,
  payment_deadline_hours,
  instructions
)
SELECT
  'Banco Nacional de Bolivia (BNB)',
  '1000-234567-89',
  'EducaSuite 360 S.R.L.',
  'Caja de Ahorros (BOB)',
  NULL,
  48,
  'Realiza la transferencia o escanea el código QR por el monto exacto y sube tu comprobante para activar tu inscripción.'
WHERE NOT EXISTS (SELECT 1 FROM payment_settings);
