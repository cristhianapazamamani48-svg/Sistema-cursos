-- Migración 013: Soporte para vista previa gratuita en lecciones
ALTER TABLE lessons
  ADD COLUMN IF NOT EXISTS is_free_preview BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_lessons_free_preview
  ON lessons(module_id, is_free_preview)
  WHERE deleted_at IS NULL AND is_free_preview = true;
