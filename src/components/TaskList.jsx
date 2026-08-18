import React, { useEffect, useMemo, useState } from "react";
import { apiErrorMessage } from "../api";

export default function TaskList({ api, role }) {
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("-createdAt");
  const [limit, setLimit] = useState(10);
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState({ total: 0, items: [] });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const query = useMemo(() => {
    const q = new URLSearchParams();
    if (status) q.set("status", status);
    if (sort) q.set("sort", sort);
    q.set("limit", limit);
    q.set("offset", offset);
    return q.toString();
  }, [status, sort, limit, offset]);

  const load = async () => {
    setBusy(true);
    setErr("");
    try {
      const res = await api.get(`fractals?${query}`).json();
      setData(res);
    } catch (e) {
      console.error("Loading tasks failed:", e);
      setErr(await apiErrorMessage(e, "Failed to load tasks."));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    load().catch((e) => console.error("Unexpected error while loading tasks:", e));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load() is recreated on every render
  }, [query]);

  const del = async (id) => {
    if (!confirm("Delete this task? (admin only)")) return;
    setErr("");
    try {
      await api.delete(`fractals/${id}`).json();
      await load();
    } catch (e) {
      console.error(`Deleting task ${id} failed:`, e);
      setErr(await apiErrorMessage(e, "Delete failed."));
    }
  };

  const next = () => setOffset((o) => o + limit);
  const prev = () => setOffset((o) => Math.max(0, o - limit));

  return (
    <>
      <div className="toolbar">
        <label>Status</label>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">(any)</option>
          <option value="IN_PROGRESS">IN_PROGRESS</option>
          <option value="COMPLETED">COMPLETED</option>
          <option value="FAILED">FAILED</option>
        </select>

        <label>Sort</label>
        <select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="-createdAt">Newest</option>
          <option value="createdAt">Oldest</option>
          <option value="-duration_ms">Longest duration</option>
          <option value="duration_ms">Shortest duration</option>
          <option value="-max_iter">Max iter desc</option>
          <option value="max_iter">Max iter asc</option>
        </select>

        <label>Page size</label>
        <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setOffset(0); }}>
          <option>5</option><option>10</option><option>20</option><option>50</option>
        </select>

        <button onClick={load} disabled={busy}>Refresh</button>
      </div>

      {err && <div className="error">{err}</div>}

      <table className="table">
        <thead>
          <tr>
            <th>Id</th><th>Status</th><th>Size</th><th>Iter</th><th>Duration (ms)</th><th>Image</th>{role === "admin" && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {data.items.map((t) => (
            <tr key={t.id}>
              <td title={t.id}>{t.id.slice(0,8)}…</td>
              <td>{t.status}</td>
              <td>{t.width}×{t.height}</td>
              <td>{t.max_iter}</td>
              <td>{t.duration_ms ?? "-"}</td>
              <td>
                {t.image_url ? (
                  <a href={`${import.meta.env.VITE_API_BASE_URL}${t.image_url}`} target="_blank">open</a>
                ) : "-"}
              </td>
              {role === "admin" && (
                <td><button className="danger" onClick={() => del(t.id)}>Delete</button></td>
              )}
            </tr>
          ))}
          {data.items.length === 0 && (
            <tr><td colSpan={role === "admin" ? 7 : 6} style={{ textAlign:"center" }}>{busy ? "Loading…" : "No items"}</td></tr>
          )}
        </tbody>
      </table>

      <div className="pager">
        <button disabled={offset === 0} onClick={prev}>Prev</button>
        <span>
          {offset + 1}-{Math.min(offset + limit, data.total)} / {data.total}
        </span>
        <button disabled={offset + limit >= data.total} onClick={next}>Next</button>
      </div>
    </>
  );
}
