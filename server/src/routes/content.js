// 고객용(비로그인) 콘텐츠 API: 게시판 글, 실시간 접수 현황
import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { ah, parse, HttpError, toInt } from "../lib/http.js";
import { publicTicker } from "../lib/ticker.js";

const router = Router();
const BOARDS = ["notice", "event", "review", "faq"];
const PUBLIC_FIELDS = `id, board, title, image_url, link_url, is_pinned, starts_on, ends_on,
  review_name, review_rating, review_tag, view_count, created_at`;

const listSchema = z.object({
  board: z.enum(BOARDS),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  withContent: z.enum(["0", "1"]).optional(),
});

router.get(
  "/posts",
  ah(async (req, res) => {
    const f = parse(listSchema, req.query);
    // FAQ·후기는 목록에서 본문을 바로 보여줘야 하므로 content 포함
    const withContent = f.withContent === "1" || f.board === "faq" || f.board === "review";
    const order = f.board === "faq" ? "sort_order ASC, id ASC" : "is_pinned DESC, created_at DESC, id DESC";
    const [list, count] = await Promise.all([
      query(
        `SELECT ${PUBLIC_FIELDS}${withContent ? ", content" : ""} FROM posts
          WHERE board = $1 AND is_published ORDER BY ${order}
          LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`,
        [f.board]
      ),
      query("SELECT count(*)::int AS n FROM posts WHERE board = $1 AND is_published", [f.board]),
    ]);
    res.set("Cache-Control", "public, max-age=30");
    res.json({ items: list.rows, total: count.rows[0].n, page: f.page, pageSize: f.pageSize });
  })
);

router.get(
  "/posts/:id",
  ah(async (req, res) => {
    const id = toInt(req.params.id);
    if (!id) throw new HttpError(400, "잘못된 요청입니다.");
    const { rows } = await query(
      `UPDATE posts SET view_count = view_count + 1 WHERE id = $1 AND is_published
       RETURNING ${PUBLIC_FIELDS}, content`,
      [id]
    );
    if (!rows[0]) throw new HttpError(404, "게시글을 찾을 수 없습니다.");
    res.json({ post: rows[0] });
  })
);

// ───────── 실시간 접수 현황 (롤링 배너) ─────────
// 최근 30일 홈페이지 접수 + 관리자 > 실시간 현황에서 숨기기·수정·직접 추가한 항목 (lib/ticker.js).
// 이름은 첫 글자만 남기고 가리며 연락처·메모 등은 절대 내보내지 않는다.
// 항목이 적으면 클라이언트가 혜택 안내 문구로 대체한다.
router.get(
  "/ticker",
  ah(async (req, res) => {
    res.set("Cache-Control", "public, max-age=30");
    res.json({ items: await publicTicker() });
  })
);

export default router;
