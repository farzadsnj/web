import React, { useEffect, useState } from "react";

const defaults = {
  fractal: "mandelbrot",
  width: 1920,
  height: 1080,
  max_iter: 3000,
  zoom: 1.0,
  x_center: -0.5,
  y_center: 0.0,
  julia_c_re: 0.285,
  julia_c_im: 0.01,
};

export default function GenerateForm({ api }) {
  const [form, setForm] = useState(defaults);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(null);
  const [imageUrl, setImageUrl] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  const set = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.type === "number" ? Number(e.target.value) : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await api.post("fractals/generate", { json: form }).json();
      setLast(res);
      const blob = await api.get(`fractals/${res.id}/image`).blob();
      setImageUrl(URL.createObjectURL(blob));
    } catch {
      setErr("Generation failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <form className="grid" onSubmit={submit}>
        <div>
          <label>Fractal</label>
          <select value={form.fractal} onChange={set("fractal")}>
            <option value="mandelbrot">Mandelbrot</option>
            <option value="julia">Julia</option>
          </select>
        </div>
        <div><label>Width</label><input type="number" value={form.width} onChange={set("width")} /></div>
        <div><label>Height</label><input type="number" value={form.height} onChange={set("height")} /></div>
        <div><label>Max Iter</label><input type="number" value={form.max_iter} onChange={set("max_iter")} /></div>
        <div><label>Zoom</label><input type="number" step="0.1" value={form.zoom} onChange={set("zoom")} /></div>
        <div><label>X Center</label><input type="number" step="0.01" value={form.x_center} onChange={set("x_center")} /></div>
        <div><label>Y Center</label><input type="number" step="0.01" value={form.y_center} onChange={set("y_center")} /></div>
        {form.fractal === "julia" && (
          <>
            <div><label>Julia c (Re)</label><input type="number" step="0.001" value={form.julia_c_re} onChange={set("julia_c_re")} /></div>
            <div><label>Julia c (Im)</label><input type="number" step="0.001" value={form.julia_c_im} onChange={set("julia_c_im")} /></div>
          </>
        )}
        <div className="row">
          <button disabled={busy} type="submit">{busy ? "Generating…" : "Generate"}</button>
        </div>
      </form>

      {err && <div className="error">{err}</div>}

      {last && last.image_exists && imageUrl && (
        <div className="preview">
          <h3>Latest Output</h3>
          <img src={imageUrl} alt="fractal" />
          <div className="row">
            <a className="link" href={imageUrl} target="_blank" rel="noreferrer">Open</a>
            <span>• {last.duration_ms} ms</span>
          </div>
        </div>
      )}
    </>
  );
}
