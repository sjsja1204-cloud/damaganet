import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { fmtDateTime } from "../lib/format";
import { useStatuses } from "../components/panel/hooks";
import { ticker } from "../config/site";
import { Field } from "./content/bits";
import "./content/editor.css";

const KST = 9 * 3600 * 1000;
/** ISO → datetime-local 값 (한국시간) */
const toLocal = (iso) => new Date(new Date(iso).getTime() + KST).toISOString().slice(0, 16);
/** datetime-local 값(한국시간) → ISO */
const toIso = (v) => new Date(`${v}:00+09:00`).toISOString();
const nowLocal = () => toLocal(new Date().toISOString());

/** 관리자: 홈페이지 '실시간 상담 신청 현황' 관리 */
export default function TickerAdminPage() {
  const statuses = useStatuses();
  const [opts, setOpts] = useState({ products: [], carriers: [] });
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState(null); // { kind, id, form }
  const [msg, setMsg] = useState(null);

  const load = useCallback(() => api("/admin/ticker").then(setData).catch((e) => setMsg({ err: true, text: e.message })), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api("/admin/settings").then((d) => setOpts({ products: d.form_options?.products || [], carriers: d.form_options?.carriers || [] })).catch(() => {});
  }, []);

  const run = async (fn, ok) => {
    try {
      await fn();
      setMsg({ text: ok });
      await load();
      return true;
    } catch (e) {
      setMsg({ err: true, text: e.message });
      return false;
    }
  };

  const leadBody = (it, over = {}) => ({
    hidden: it.hidden,
    product: it.edited && it.product !== it.original.product ? it.product : "",
    carrier: it.edited && (it.carrier || "") !== (it.original.carrier || "") ? it.carrier || "" : "",
    status: it.edited && it.status !== it.original.status ? it.status : "",
    ...over,
  });
  const toggleHidden = (it) =>
    it.kind === "lead"
      ? run(() => api(`/admin/ticker/lead/${it.leadId}`, { method: "PUT", body: leadBody(it, { hidden: !it.hidden }) }), it.hidden ? "다시 보이게 했습니다." : "숨겼습니다.")
      : run(() => api(`/admin/ticker/manual/${it.itemId}/hidden`, { method: "PATCH", body: { hidden: !it.hidden } }), it.hidden ? "다시 보이게 했습니다." : "숨겼습니다.");
  const resetLead = (it) => run(() => api(`/admin/ticker/lead/${it.leadId}`, { method: "PUT", body: { hidden: it.hidden } }), "접수 원래 내용으로 되돌렸습니다.");
  const remove = (it) =>
    confirm(`'${it.maskedName} 님 · ${it.product}' 항목을 삭제할까요?\n삭제하면 되돌릴 수 없어요. 잠시 내리려면 '숨기기'를 쓰세요.`) &&
    run(() => api(`/admin/ticker/manual/${it.itemId}`, { method: "DELETE" }), "삭제했습니다.");

  const openNew = () => setEdit({ kind: "manual", form: { name: "", product: opts.products[0] || "", carrier: "", status: "상담중", shownAt: nowLocal(), hidden: false } });
  const openEdit = (it) => {
    setEdit(it.kind === "lead"
      ? { kind: "lead", id: it.leadId, item: it, form: { product: it.product, carrier: it.carrier || "", status: it.status, hidden: it.hidden } }
      : { kind: "manual", id: it.itemId, form: { name: it.name, product: it.product, carrier: it.carrier || "", status: it.status, shownAt: toLocal(it.shownAt), hidden: it.hidden } });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const f = edit?.form;
  const set = (k, v) => setEdit({ ...edit, form: { ...edit.form, [k]: v } });
  const save = async (e) => {
    e.preventDefault();
    let fn;
    if (edit.kind === "lead") {
      const o = edit.item.original;
      const body = {
        hidden: f.hidden,
        product: f.product.trim() && f.product.trim() !== o.product ? f.product : "",
        carrier: f.carrier.trim() !== (o.carrier || "") ? f.carrier : "",
        status: f.status.trim() && f.status.trim() !== o.status ? f.status : "",
      };
      fn = () => api(`/admin/ticker/lead/${edit.id}`, { method: "PUT", body });
    } else {
      const body = { ...f, shownAt: toIso(f.shownAt) };
      fn = () => (edit.id ? api(`/admin/ticker/manual/${edit.id}`, { method: "PUT", body }) : api("/admin/ticker/manual", { method: "POST", body }));
    }
    if (await run(fn, "저장했습니다. 홈페이지에는 30초 안에 반영됩니다.")) setEdit(null);
  };
  const formErr = f && edit.kind === "manual" && (!f.name.trim() ? "이름을 입력하세요." : !f.product.trim() ? "상품을 입력하세요." : !f.status.trim() ? "상태를 입력하세요." : !f.shownAt ? "표시 시각을 입력하세요." : "");

  const items = data?.items || [];
  const visible = items.filter((it) => !it.hidden).length;
  const shownOnSite = Math.min(visible, 15);

  return (
    <div className="editor-page">
      <h2 className="page-title">실시간 상담 현황</h2>
      <p className="page-desc">
        홈페이지 메인의 <b>'실시간 상담 신청 현황'</b>입니다. 최근 {data?.days ?? 30}일 홈페이지 신청이 자동으로 올라오고, 여기서 <b>숨기기·표시 수정·직접 추가</b>를 할 수 있습니다.
        고객 화면에는 이름 첫 글자만 보이고 연락처는 보이지 않습니다.
      </p>
      <div className="alert alert-info">
        지금 보이는 항목 <b>{visible}건</b> (홈페이지에는 최신 {shownOnSite}건).{" "}
        {visible >= ticker.minRealItems
          ? "홈페이지에 현황이 표시되고 있습니다."
          : `${ticker.minRealItems}건 미만이라 홈페이지에는 현황 대신 '혜택 안내 문구'(메인 화면 메뉴)가 나옵니다.`}
      </div>
      <div className="toolbar">
        <span className="hint">테스트 접수는 <b>숨기기</b>를 누르면 접수 DB는 그대로 두고 현황에서만 빠집니다.</span>
        <span className="spacer" />
        <button className="btn btn-sm btn-primary" onClick={openNew}>+ 직접 추가</button>
      </div>
      {msg && <div className={`alert ${msg.err ? "alert-err" : "alert-ok"}`} onClick={() => setMsg(null)}>{msg.text}</div>}

      {edit && (
        <form className="card ecard-body" onSubmit={save}>
          <b>{edit.kind === "lead" ? `실제 접수 #${edit.id} 표시 수정` : edit.id ? "직접 추가 항목 수정" : "직접 추가"}</b>
          {edit.kind === "manual" && <p className="hint">전화·방문 등 홈페이지 밖에서 받은 <b>실제 상담 건</b>만 추가하세요. 실제로 없는 신청을 넣으면 거짓 광고가 될 수 있습니다.</p>}
          {edit.kind === "lead" && <p className="hint">비워 두거나 원래 값과 같으면 접수 내용을 그대로 씁니다. 접수 DB 자체는 바뀌지 않습니다. (원래: {edit.item.original.product} · {edit.item.original.carrier || "통신사 없음"} · {edit.item.original.status})</p>}
          <div className="efields">
            {edit.kind === "manual" && (
              <Field label="이름" hint="(홈페이지엔 첫 글자만: 홍**)"><input className="input" value={f.name} maxLength={50} onChange={(e) => set("name", e.target.value)} placeholder="홍길동" /></Field>
            )}
            <Field label="상품"><input className="input" list="tk-products" value={f.product} maxLength={30} onChange={(e) => set("product", e.target.value)} /></Field>
            <Field label="통신사" hint="(비우면 표시 안 함)"><input className="input" list="tk-carriers" value={f.carrier} maxLength={30} onChange={(e) => set("carrier", e.target.value)} /></Field>
            <Field label="상태"><input className="input" list="tk-statuses" value={f.status} maxLength={30} onChange={(e) => set("status", e.target.value)} /></Field>
            {edit.kind === "manual" && (
              <Field label="표시 시각" hint={`(한국시간, 최근 ${data?.days ?? 30}일 안)`}><input type="datetime-local" className="input" value={f.shownAt} max={nowLocal()} onChange={(e) => set("shownAt", e.target.value)} /></Field>
            )}
          </div>
          <datalist id="tk-products">{opts.products.map((p) => <option key={p} value={p} />)}</datalist>
          <datalist id="tk-carriers">{opts.carriers.filter((c) => c !== "상관없음").map((c) => <option key={c} value={c} />)}</datalist>
          <datalist id="tk-statuses">{statuses.map((s) => <option key={s.id} value={s.name} />)}</datalist>
          <label className="switch-row"><input type="checkbox" checked={f.hidden} onChange={(e) => set("hidden", e.target.checked)} /> <b>숨기기</b> (홈페이지 현황에 안 나옴)</label>
          {formErr && <span className="err">{formErr}</span>}
          <div className="toolbar" style={{ margin: 0 }}>
            <span className="spacer" />
            <button type="button" className="btn btn-sm" onClick={() => setEdit(null)}>취소</button>
            <button className="btn btn-sm btn-primary" disabled={!!formErr}>저장</button>
          </div>
        </form>
      )}

      {!data ? <p className="hint">불러오는 중…</p> : (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr><th>표시 시각</th><th>구분</th><th>홈페이지 표시</th><th>상태</th><th>보이기</th><th /></tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.key} className={it.hidden ? "muted" : ""}>
                  <td className="nowrap muted">{fmtDateTime(it.shownAt)}</td>
                  <td className="nowrap">
                    {it.kind === "lead" ? <>실제 접수 <span className="hint">#{it.leadId} {it.name}</span></> : <>직접 추가 <span className="hint">{it.name}</span></>}
                    {it.edited && <span className="badge" style={{ marginLeft: 4 }}>수정됨</span>}
                  </td>
                  <td>{it.maskedName} 님 · {it.carrier ? `${it.carrier} ` : ""}{it.product} 상담 신청</td>
                  <td className="nowrap">{it.status}</td>
                  <td className="nowrap">
                    <label className="toggle">
                      <input type="checkbox" checked={!it.hidden} onChange={() => toggleHidden(it)} aria-label="홈페이지에 보이기" />
                      <span>{it.hidden ? "숨김" : "보임"}</span>
                    </label>
                  </td>
                  <td className="nowrap" style={{ textAlign: "right" }}>
                    <button className="btn btn-sm" onClick={() => openEdit(it)}>수정</button>{" "}
                    {it.kind === "lead"
                      ? it.edited && <button className="btn btn-sm" onClick={() => resetLead(it)}>원래대로</button>
                      : <button className="btn btn-sm" onClick={() => remove(it)}>삭제</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!items.length && <div className="tbl-empty">최근 {data.days}일 동안 표시할 항목이 없습니다.</div>}
        </div>
      )}
    </div>
  );
}
