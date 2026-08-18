import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

export default function TaskList({ api, role }) {
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("-createdAt");
  const [limit, setLimit] = useState(10);
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState({ total: 0, items: [] });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const imageUrlsRef = useRef({});
  const [loadingImageIds, setLoadingImageIds] = useState(new Set());

  useEffect(() => {
    const previousUrls = imageUrlsRef.current;
    imageUrlsRef.current = {};
    Object.values(previousUrls).forEach((url) => URL.revokeObjectURL(url));
    setLoadingImageIds(new Set());
  }, [data.items]);

  useEffect(() => () => {
    const urls = imageUrlsRef.current;
    imageUrlsRef.current = {};
    Object.values(urls).forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const query = useMemo(() => {
    const q = new URLSearchParams();
    if (status) q.set("status", status);
    if (sort) q.set("sort", sort);
    q.set("limit", limit);
    q.set("offset", offset);
    return q.toString();
  }, [status, sort, limit, offset]);

  const load = useCallback(async () => {
    setBusy(true);
    setErr("");
    try {
      const res = await api.get(`fractals?${query}`).json();
      setData(res);
    } catch {
      setErr("Failed to load tasks.");
    } finally {
      setBusy(false);
    }
  }, [api, query]);

  useEffect(() => { load(); }, [load]);

  const del = async (id) => {
    if (!confirm("Delete this task? (admin only)")) return;
    try {
      await api.delete(`fractals/${id}`).json();
      load();
    } catch {
      alert("Delete failed (admin only).");
    }
  };

  const openImage = async (task) => {
    const existingUrl = imageUrlsRef.current[task.id];
    if (existingUrl) {
      window.open(existingUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (loadingImageIds.has(task.id)) return;
    setLoadingImageIds((ids) => new Set(ids).add(task.id));
    try {
      const blob = await api.get(`fractals/${task.id}/image`).blob();
      const url = URL.createObjectURL(blob);
      imageUrlsRef.current = { ...imageUrlsRef.current, [task.id]: url };
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      setErr("Failed to load image.");
    } finally {
      setLoadingImageIds((ids) => {
        const next = new Set(ids);
        next.delete(task.id);
        return next;
      });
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
                {t.image_exists ? (
                  <button onClick={() => openImage(t)} disabled={loadingImageIds.has(t.id)}>
                    {loadingImageIds.has(t.id) ? "loading…" : "open"}
                  </button>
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
