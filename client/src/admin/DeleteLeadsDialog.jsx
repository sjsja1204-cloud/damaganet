import { useEffect, useRef, useState } from "react";

const TYPE_FROM = 10; // 이 건수 이상이면 "삭제" 글자를 직접 입력해야 함
const WORD = "삭제";

/** 접수 삭제 확인 창. onConfirm 은 Promise 를 돌려주고, 실패하면 throw */
export default function DeleteLeadsDialog({ count, onCancel, onConfirm }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const cancelRef = useRef(null);
  const needType = count >= TYPE_FROM;
  const ok = !needType || typed.trim() === WORD;

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape" && !busy) { e.stopPropagation(); onCancel(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onCancel, busy]);

  const submit = async (e) => {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    setErr("");
    try {
      await onConfirm();
    } catch (x) {
      setErr(x.message);
      setBusy(false);
    }
  };

  return (
    <>
      <div className="confirm-dim" onClick={() => !busy && onCancel()} />
      <form className="confirm-box" role="alertdialog" aria-modal="true" aria-labelledby="del-title" onSubmit={submit}>
        <h3 id="del-title">접수 삭제</h3>
        <p>선택한 <b>{count.toLocaleString()}건</b>을 삭제합니다. 삭제하면 되돌릴 수 없습니다.</p>
        <p className="hint">메모·상태 변경 이력·배정 기록도 함께 지워집니다.</p>
        {needType && (
          <label className="field" style={{ margin: "12px 0 0" }}>
            <span className="field-label">확인을 위해 <b>{WORD}</b>를 입력하세요</span>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={WORD} autoComplete="off" autoFocus />
          </label>
        )}
        {err && <div className="alert alert-err" style={{ margin: "12px 0 0" }}>{err}</div>}
        <div className="confirm-actions">
          <button type="button" className="btn" ref={cancelRef} onClick={onCancel} disabled={busy}>취소</button>
          <button type="submit" className="btn btn-dark" disabled={!ok || busy}>{busy ? "삭제 중…" : "삭제"}</button>
        </div>
      </form>
    </>
  );
}
