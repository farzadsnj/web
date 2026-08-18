import React, { useCallback, useState } from "react";
import { assetUrl } from "../api";
import { useAsyncAction } from "../hooks/useAsyncAction";
import { NumberField, SelectField } from "./Field";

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

const fractalOptions = [
  { value: "mandelbrot", label: "Mandelbrot" },
  { value: "julia", label: "Julia" },
];

export default function GenerateForm({ api }) {
  const [form, setForm] = useState(defaults);
  const [last, setLast] = useState(null);

  const set = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.type === "number" ? Number(e.target.value) : e.target.value }));

  const generate = useCallback(
    async (params) => {
      const res = await api.post("fractals/generate", { json: params }).json();
      setLast(res);
    },
    [api],
  );
  const { busy, err, run } = useAsyncAction(generate, "Generation failed.");

  const submit = (e) => {
    e.preventDefault();
    run(form);
  };

  return (
    <>
      <form className="grid" onSubmit={submit}>
        <SelectField label="Fractal" value={form.fractal} onChange={set("fractal")} options={fractalOptions} />
        <NumberField label="Width" value={form.width} onChange={set("width")} />
        <NumberField label="Height" value={form.height} onChange={set("height")} />
        <NumberField label="Max Iter" value={form.max_iter} onChange={set("max_iter")} />
        <NumberField label="Zoom" step="0.1" value={form.zoom} onChange={set("zoom")} />
        <NumberField label="X Center" step="0.01" value={form.x_center} onChange={set("x_center")} />
        <NumberField label="Y Center" step="0.01" value={form.y_center} onChange={set("y_center")} />
        {form.fractal === "julia" && (
          <>
            <NumberField label="Julia c (Re)" step="0.001" value={form.julia_c_re} onChange={set("julia_c_re")} />
            <NumberField label="Julia c (Im)" step="0.001" value={form.julia_c_im} onChange={set("julia_c_im")} />
          </>
        )}
        <div className="row">
          <button disabled={busy} type="submit">{busy ? "Generating…" : "Generate"}</button>
        </div>
      </form>

      {err && <div className="error">{err}</div>}

      {last && last.image_url && (
        <div className="preview">
          <h3>Latest Output</h3>
          <img src={assetUrl(last.image_url)} alt="fractal" />
          <div className="row">
            <a className="link" href={assetUrl(last.image_url)} target="_blank">Open</a>
            <span>• {last.duration_ms} ms</span>
          </div>
        </div>
      )}
    </>
  );
}
