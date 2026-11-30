-- 통신사가 5곳(LG헬로비전 추가)이 되어 메인 문구 수정
--  1) '통신사 4곳' → '통신사 5곳' (메인 배너 제목, 혜택 문구)
--  2) 메인 배너 설명의 통신사 나열에 LG헬로비전 추가
-- 정확히 이 문구가 남아 있을 때만 바뀜 (관리자가 다르게 고친 문구는 그대로). 여러 번 실행해도 같음.
UPDATE site_content
   SET draft = replace(draft::text, '통신사 4곳', '통신사 5곳')::jsonb
 WHERE key IN ('hero', 'benefits') AND draft::text LIKE '%통신사 4곳%';

UPDATE site_content
   SET published = replace(published::text, '통신사 4곳', '통신사 5곳')::jsonb
 WHERE key IN ('hero', 'benefits') AND published::text LIKE '%통신사 4곳%';

UPDATE site_content
   SET draft = replace(draft::text, 'KT · LG U+ · SK · 스카이라이프 최신 요금', 'KT · LG U+ · SK · 스카이라이프 · LG헬로비전 최신 요금')::jsonb
 WHERE key = 'hero' AND draft::text LIKE '%KT · LG U+ · SK · 스카이라이프 최신 요금%';

UPDATE site_content
   SET published = replace(published::text, 'KT · LG U+ · SK · 스카이라이프 최신 요금', 'KT · LG U+ · SK · 스카이라이프 · LG헬로비전 최신 요금')::jsonb
 WHERE key = 'hero' AND published::text LIKE '%KT · LG U+ · SK · 스카이라이프 최신 요금%';
