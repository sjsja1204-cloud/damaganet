import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import Icon from "./Icon";

const KST_OFFSET = 9 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
const storageKey = (id) => `dg_popup_hide_until_${id}`;
const PC_QUERY = "(min-width: 768px)";
const SWIPE_MIN = 40; // px

/** 한국시간 기준 다음 자정 (epoch ms) */
export function nextKstMidnight(now = Date.now()) {
  return Math.floor((now + KST_OFFSET) / DAY) * DAY + DAY - KST_OFFSET;
}

function hiddenToday(id) {
  try {
    const until = Number(localStorage.getItem(storageKey(id)) || 0);
    return until && Date.now() < until;
  } catch {
    return false; // 저장소 차단 시 매번 표시
  }
}

/** 업로드 파일명 끝의 "-800x1444.webp" 에서 가로·세로를 읽음. 예전 파일(크기 없음)은 팝업 기본 800x1444 */
function imgSize(url) {
  const m = /-(\d{2,5})x(\d{2,5})\.(webp|jpe?g|png)$/i.exec(url || "");
  return m ? { width: Number(m[1]), height: Number(m[2]) } : { width: 800, height: 1444 };
}

function useIsPc() {
  const get = () => typeof window !== "undefined" && window.matchMedia?.(PC_QUERY).matches;
  const [pc, setPc] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia?.(PC_QUERY);
    if (!mq) return;
    const on = () => setPc(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return pc;
}

/**
 * 이벤트 팝업 (관리자 > 팝업 관리). 노출 기간·켜짐 여부·순서는 서버가 판단.
 * - PC(768px 이상): 관리자 순서대로 가로로 나란히, 넘치면 다음 줄
 * - 모바일: 한 번에 하나, 좌우 넘기기(스와이프·화살표) + "1/2"
 * - 닫기·'오늘 하루 보지 않기'는 팝업마다 따로. 배경은 모두 닫혔을 때만 사라짐
 */
export default function EventPopup() {
  const [list, setList] = useState([]);
  const [cur, setCur] = useState(0); // 모바일에서 보고 있는 팝업 순번
  const isPc = useIsPc();
  const touchX = useRef(null);

  useEffect(() => {
    api("/popups")
      .then((d) => setList(d.items.filter((p) => !hiddenToday(p.id))))
      .catch(() => {});
  }, []);

  // 닫아서 개수가 줄면 순번을 범위 안으로
  const idx = Math.min(cur, Math.max(list.length - 1, 0));

  const close = (id) => setList((l) => l.filter((p) => p.id !== id));

  useEffect(() => {
    if (!list.length) return;
    // Esc: 모바일은 보고 있는 팝업, PC는 첫 번째 팝업만 닫음
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      const target = isPc ? list[0] : list[idx];
      if (target) close(target.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [list, idx, isPc]);

  if (!list.length) return null;

  const hideToday = (id) => {
    try {
      localStorage.setItem(storageKey(id), String(nextKstMidnight()));
    } catch {
      /* noop */
    }
    close(id);
  };
  const go = (p) => {
    close(p.id);
    if (p.link?.startsWith("#")) {
      document.getElementById(p.link.slice(1))?.scrollIntoView({ behavior: "smooth" });
    } else if (p.link?.startsWith("/")) {
      window.location.href = p.link;
    } else if (p.link) {
      window.open(p.link, "_blank", "noopener");
    }
  };

  const multi = list.length > 1;
  const move = (d) => setCur((idx + d + list.length) % list.length);

  const card = (p) => (
    <div key={p.id} className="popup">
      {p.image_url ? (
        <button className="popup-img" onClick={() => go(p)}>
          <img src={p.image_url} alt={p.alt || p.title || "이벤트"} {...imgSize(p.image_url)} fetchpriority="high" decoding="async" />
        </button>
      ) : (
        <div className="popup-body">
          <span className="badge badge-accent">EVENT</span>
          <h3>{p.title}</h3>
          {p.body.split("\n").filter(Boolean).map((l, i) => <p key={i}>{l}</p>)}
          {p.link && <button className="btn btn-primary btn-block" onClick={() => go(p)}>{p.button_text || "자세히 보기"}</button>}
        </div>
      )}
      <div className="popup-foot">
        <button onClick={() => hideToday(p.id)}>오늘 하루 보지 않기</button>
        <button onClick={() => close(p.id)}>닫기</button>
      </div>
    </div>
  );

  return (
    // 배경 클릭: 팝업이 하나 남았을 때만 그 팝업을 닫음 (여러 개면 한꺼번에 닫히지 않게)
    <div className="popup-dim" role="dialog" aria-modal="true" aria-label="이벤트 안내"
      onClick={(e) => { if (e.target === e.currentTarget && !multi) close(list[0].id); }}>
      {isPc ? (
        <div className="popup-row">{list.map(card)}</div>
      ) : (
        <div className="popup-slide"
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touchX.current == null || !multi) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) >= SWIPE_MIN) move(dx < 0 ? 1 : -1);
          }}>
          {card(list[idx])}
          {multi && (
            <div className="popup-nav">
              <button type="button" aria-label="이전 팝업" onClick={() => move(-1)}><Icon name="chevronLeft" size={20} /></button>
              <span aria-live="polite">{idx + 1} / {list.length}</span>
              <button type="button" aria-label="다음 팝업" onClick={() => move(1)}><Icon name="chevronRight" size={20} /></button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
