import React, { useCallback, useEffect, useMemo, useState } from "react";
import { assetUrl } from "../api";
import { useAsyncAction } from "../hooks/useAsyncAction";
import { SelectField } from "./Field";

const statusOptions = [
  { value: "", label: "(any)" },
  { value: "IN_PROGRESS", label: "IN_PROGRESS" },
  { value: "COMPLETED", label: "COMPLETED" },
  { value: "FAILED", label: "FAILED" },
];

const sortOptions = [
  { value: "-created_at", label: "Newest" },
  { value: "created_at", label: "Oldest" },
  { value: "-duration_ms", label: "Longest duration" },
  { value: "duration_ms", label: "Shortest duration" },
  { value: "-max_iter", label: "Max iter desc" },
  { value: "max_iter", label: "Max iter asc" },
];

const pageSizeOptions = [5, 10, 20, 50].map((n) => ({ value: n, label: String(n) }));

export default function TaskList({ api, role }) {
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("-created_at");
  const [limit, setLimit] = useState(10);
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState({ total: 0, items: [] });

  const query = useMemo(() => {
    const q = new URLSearchParams();
    if (status) q.set("status", status);
    if (sort) q.set("sort", sort);
    q.set("limit", limit);
    q.set("offset", offset);
    return q.toString();
  }, [status, sort, limit, offset]);

  const fetchTasks = useCallback(async () => {
    const res = await api.get(`fractals?${query}`).json();
    setData(res);
  }, [api, query]);
  const { busy, err, run: load } = useAsyncAction(fetchTasks, "Failed to load tasks.");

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

  const next = () => setOffset((o) => o + limit);
  const prev = () => setOffset((o) => Math.max(0, o - limit));

  return (
    <>
      <div className="toolbar">
        <SelectField
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={statusOptions}
        />

        <SelectField label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} options={sortOptions} />

        <SelectField
          label="Page size"
          value={limit}
          onChange={(e) => { setLimit(Number(e.target.value)); setOffset(0); }}
          options={pageSizeOptions}
        />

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
                  <a href={assetUrl(t.image_url)} target="_blank">open</a>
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
