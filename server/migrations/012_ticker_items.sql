-- 실시간 상담 현황 관리 (관리자 > 실시간 현황)
-- lead_id 가 있으면: 실제 접수의 표시 덮어쓰기/숨기기 (NULL 인 칸은 접수 원래 값 사용)
-- lead_id 가 없으면: 관리자가 직접 추가한 항목 (전화·방문 등 실제 상담 건)
CREATE TABLE IF NOT EXISTS ticker_items (
  id          SERIAL PRIMARY KEY,
  lead_id     INTEGER      UNIQUE REFERENCES leads(id) ON DELETE CASCADE,
  name        VARCHAR(50),
  product     VARCHAR(30),
  carrier     VARCHAR(30),
  status      VARCHAR(30),
  shown_at    TIMESTAMPTZ,
  is_hidden   BOOLEAN      NOT NULL DEFAULT FALSE,
  updated_by  INTEGER      REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ticker_items_shown ON ticker_items(shown_at) WHERE lead_id IS NULL;
