// 관리자: 실시간 상담 현황 — 실제 접수 숨기기·표시 수정, 직접 추가·수정·삭제
import { Router } from "express";
import { z } from "zod";
import { query } from "../../db.js";
import { ah, parse, HttpError, toInt } from "../../lib/http.js";
import { logAccess } from "../../lib/accessLog.js";
import { tickerRows, maskName, clearTickerCache, TICKER_DAYS } from "../../lib/ticker.js";

const router = Router();
const opt = (max) => z.string().trim().max(max, `${max}자 이내로 입력하세요.`).default("").transform((v) => v || null);

router.get("/", ah(async (req, res) => {
  const rows = await tickerRows({ includeHidden: true, limit: 0 });
  res.json({
    days: TICKER_DAYS,
    items: rows.map((r) => ({
      key: r.kind === "lead" ? `l${r.lead_id}` : `m${r.item_id}`,
      kind: r.kind,
      leadId: r.lead_id,
      itemId: r.item_id,
      name: r.raw_name,
      maskedName: maskName(r.raw_name),
      product: r.product,
      carrier: r.carrier,
      status: r.status,
      shownAt: r.shown_at,
      hidden: r.is_hidden,
      edited: r.is_edited,
      original: r.kind === "lead" ? { product: r.orig_product || "상담", carrier: r.orig_carrier, status: r.orig_status } : null,
    })),
  });
}));

// 실제 접수: 숨기기 / 표시 내용 덮어쓰기 (빈 칸 = 접수 원래 값)
const leadSchema = z.object({ hidden: z.boolean(), product: opt(30), carrier: opt(30), status: opt(30) });
router.put("/lead/:leadId", ah(async (req, res) => {
  const leadId = toInt(req.params.leadId);
  if (!leadId) throw new HttpError(400, "잘못된 요청입니다.");
  const b = parse(leadSchema, req.body);
  const { rows } = await query("SELECT 1 FROM leads WHERE id = $1", [leadId]);
  if (!rows[0]) throw new HttpError(404, "접수를 찾을 수 없습니다.");
  if (!b.hidden && !b.product && !b.carrier && !b.status) {
    await query("DELETE FROM ticker_items WHERE lead_id = $1", [leadId]); // 원래대로
  } else {
    await query(
      `INSERT INTO ticker_items (lead_id, product, carrier, status, is_hidden, updated_by) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (lead_id) DO UPDATE SET product=EXCLUDED.product, carrier=EXCLUDED.carrier, status=EXCLUDED.status,
         is_hidden=EXCLUDED.is_hidden, updated_by=EXCLUDED.updated_by, updated_at=now()`,
      [leadId, b.product, b.carrier, b.status, b.hidden, req.user.id]
    );
  }
  clearTickerCache();
  await logAccess(req, "ticker.lead", leadId, { hidden: b.hidden, edited: Boolean(b.product || b.carrier || b.status) });
  res.json({ ok: true });
}));

// 직접 추가 항목
const manualSchema = z.object({
  name: z.string().trim().min(1, "이름을 입력하세요.").max(50),
  product: z.string().trim().min(1, "상품을 입력하세요.").max(30),
  carrier: opt(30),
  status: z.string().trim().min(1, "상태를 입력하세요.").max(30),
  shownAt: z.string().datetime({ offset: true, message: "표시 시각이 올바르지 않습니다." }),
  hidden: z.boolean().default(false),
}).refine((m) => new Date(m.shownAt) <= new Date(Date.now() + 60_000), { message: "표시 시각은 지금보다 늦을 수 없습니다.", path: ["shownAt"] })
  .refine((m) => new Date(m.shownAt) >= new Date(Date.now() - TICKER_DAYS * 86_400_000), { message: `최근 ${TICKER_DAYS}일 안의 시각만 표시됩니다.`, path: ["shownAt"] });
const mValues = (m) => [m.name, m.product, m.carrier, m.status, m.shownAt, m.hidden];

router.post("/manual", ah(async (req, res) => {
  const m = parse(manualSchema, req.body);
  const { rows } = await query(
    `INSERT INTO ticker_items (name, product, carrier, status, shown_at, is_hidden, updated_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [...mValues(m), req.user.id]
  );
  clearTickerCache();
  await logAccess(req, "ticker.create", rows[0].id);
  res.status(201).json({ id: rows[0].id });
}));

router.put("/manual/:id", ah(async (req, res) => {
  const id = toInt(req.params.id);
  const m = parse(manualSchema, req.body);
  const { rowCount } = await query(
    `UPDATE ticker_items SET name=$2, product=$3, carrier=$4, status=$5, shown_at=$6, is_hidden=$7, updated_by=$8, updated_at=now()
      WHERE id = $1 AND lead_id IS NULL`,
    [id, ...mValues(m), req.user.id]
  );
  if (!rowCount) throw new HttpError(404, "항목을 찾을 수 없습니다.");
  clearTickerCache();
  await logAccess(req, "ticker.update", id);
  res.json({ ok: true });
}));

router.patch("/manual/:id/hidden", ah(async (req, res) => {
  const id = toInt(req.params.id);
  const { hidden } = parse(z.object({ hidden: z.boolean() }), req.body);
  const { rowCount } = await query("UPDATE ticker_items SET is_hidden=$2, updated_by=$3, updated_at=now() WHERE id=$1 AND lead_id IS NULL", [id, hidden, req.user.id]);
  if (!rowCount) throw new HttpError(404, "항목을 찾을 수 없습니다.");
  clearTickerCache();
  await logAccess(req, "ticker.hidden", id, { hidden });
  res.json({ ok: true });
}));

router.delete("/manual/:id", ah(async (req, res) => {
  const id = toInt(req.params.id);
  const { rowCount } = await query("DELETE FROM ticker_items WHERE id = $1 AND lead_id IS NULL", [id]);
  if (!rowCount) throw new HttpError(404, "항목을 찾을 수 없습니다.");
  clearTickerCache();
  await logAccess(req, "ticker.delete", id);
  res.json({ ok: true });
}));

export default router;
