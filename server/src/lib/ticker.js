// 실시간 상담 현황: 최근 30일 홈페이지 실제 접수 + 관리자 덮어쓰기/숨기기 + 관리자 직접 추가 항목
import { query } from "../db.js";

export const TICKER_DAYS = 30;
export const TICKER_LIMIT = 15;

/** 이름 첫 글자만 남기고 가림 */
export const maskName = (n) => {
  const s = String(n || "").trim();
  if (!s) return "고객";
  return s[0] + "*".repeat(Math.max(1, Math.min(s.length - 1, 3)));
};

/**
 * 관리자 화면·공개 화면 공통 목록 (최신순).
 * @param {{ includeHidden?: boolean, limit?: number }} opt
 */
export async function tickerRows({ includeHidden = false, limit = TICKER_LIMIT } = {}) {
  const hidden = includeHidden ? "" : "AND NOT coalesce(t.is_hidden, false)";
  const { rows } = await query(
    `SELECT * FROM (
       SELECT 'lead' AS kind, l.id AS lead_id, t.id AS item_id,
              l.name AS raw_name, coalesce(t.product, l.products[1], '상담') AS product,
              NULLIF(coalesce(t.carrier, l.carrier), '상관없음') AS carrier,
              coalesce(t.status, s.name) AS status, l.created_at AS shown_at,
              coalesce(t.is_hidden, false) AS is_hidden,
              (t.product IS NOT NULL OR t.carrier IS NOT NULL OR t.status IS NOT NULL) AS is_edited,
              l.products[1] AS orig_product, l.carrier AS orig_carrier, s.name AS orig_status
         FROM leads l
         JOIN lead_statuses s ON s.id = l.status_id
         LEFT JOIN ticker_items t ON t.lead_id = l.id
        WHERE l.created_at >= now() - interval '${TICKER_DAYS} days' AND l.source = 'web' AND l.consent_at IS NOT NULL ${hidden}
       UNION ALL
       SELECT 'manual', NULL, t.id, t.name, t.product, NULLIF(t.carrier, ''), t.status, t.shown_at,
              t.is_hidden, false, NULL, NULL, NULL
         FROM ticker_items t
        WHERE t.lead_id IS NULL AND t.shown_at >= now() - interval '${TICKER_DAYS} days' AND t.shown_at <= now()
              ${includeHidden ? "" : "AND NOT t.is_hidden"}
     ) x
     ORDER BY shown_at DESC
     ${limit ? `LIMIT ${Number(limit)}` : ""}`
  );
  return rows;
}

let cache = { at: 0, data: null };
export const clearTickerCache = () => { cache = { at: 0, data: null }; };

/** 공개 화면용 (30초 캐시). 이름은 가리고 연락처·메모 등은 내보내지 않음 */
export async function publicTicker() {
  if (!cache.data || Date.now() - cache.at > 30_000) {
    const rows = await tickerRows();
    cache = {
      at: Date.now(),
      data: rows.map((r) => ({
        name: maskName(r.raw_name),
        product: r.product || "상담",
        carrier: r.carrier || null,
        status: r.status,
        createdAt: r.shown_at,
      })),
    };
  }
  return cache.data;
}
