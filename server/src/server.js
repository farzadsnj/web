import "dotenv/config";
import express from "express";
import cors from "cors";
import morgan from "morgan";
import fs from "fs";
import path from "path";
import { issueToken, USERS, requireAuth, requireAdmin } from "./auth.js";
import { generateFractalPNG } from "./compute.js";
import { paths, createTask, updateTask, getTask, deleteTask, listTasks } from "./db.js";
import { HttpError, badRequest, errorHandler, notFoundHandler } from "./errors.js";

const app = express();
const PORT = Number(process.env.PORT || 8000);
const STATUSES = ["IN_PROGRESS", "COMPLETED", "FAILED"];
const SORT_FIELDS = ["createdAt", "completedAt", "duration_ms", "max_iter", "status"];

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(morgan("dev"));

// Serve images statically
app.use("/images", express.static(paths.IMG_DIR));

// Health
app.get("/api/v1/health", (req, res) => {
  res.json({ ok: true, service: "fractal", time: new Date().toISOString() });
});

// --- Auth (hard-coded users) ---
app.post("/login", (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== "string" || typeof password !== "string") {
    throw badRequest("username and password are required");
  }
  const u = USERS[username];
  if (!u || u.password !== password) return res.status(401).json({ error: "Invalid credentials" });
  const token = issueToken(username, u.role);
  res.json({ access_token: token, token_type: "bearer" });
});

// --- Generate (CPU-intensive) ---
app.post("/api/v1/fractals/generate", requireAuth, async (req, res) => {
  const p = req.body || {};
  const kind = p.fractal ?? "mandelbrot";
  if (kind !== "mandelbrot" && kind !== "julia") {
    throw badRequest(`Unknown fractal "${kind}"; expected "mandelbrot" or "julia"`);
  }
  const width = requireInt(p.width, "width", { min: 1, max: 8000, fallback: 1920 });
  const height = requireInt(p.height, "height", { min: 1, max: 8000, fallback: 1080 });
  const maxIter = requireInt(p.max_iter, "max_iter", { min: 1, max: 100000, fallback: 3000 });
  const zoom = requireNumber(p.zoom, "zoom", { fallback: 1.0 });
  if (zoom <= 0) throw badRequest("zoom must be greater than 0");
  const xCenter = requireNumber(p.x_center, "x_center", { fallback: -0.5 });
  const yCenter = requireNumber(p.y_center, "y_center", { fallback: 0.0 });
  const juliaRe = requireNumber(p.julia_c_re, "julia_c_re", { fallback: 0.285 });
  const juliaIm = requireNumber(p.julia_c_im, "julia_c_im", { fallback: 0.01 });

  const taskId = cryptoRandomId();
  const outfile = path.join(paths.IMG_DIR, `${taskId}.png`);

  await createTask({
    id: taskId,
    user: req.user.username,
    role: req.user.role,
    status: "IN_PROGRESS",
    createdAt: new Date().toISOString(),
    width,
    height,
    max_iter: maxIter,
    params: p
  });

  const started = performance.now();
  try {
    await generateFractalPNG({
      kind,
      width,
      height,
      maxIter,
      zoom,
      xCenter,
      yCenter,
      juliaRe,
      juliaIm,
      outPath: outfile
    });
  } catch (e) {
    // Record the failure, but never let bookkeeping hide the original error.
    try {
      await updateTask(taskId, { status: "FAILED", completedAt: new Date().toISOString() });
    } catch (updateError) {
      console.error(`[error] could not mark task ${taskId} as FAILED:`, updateError);
    }
    throw new HttpError(500, "Fractal generation failed", { cause: e });
  }

  const duration_ms = Math.round(performance.now() - started);
  await updateTask(taskId, {
    status: "COMPLETED",
    completedAt: new Date().toISOString(),
    duration_ms,
    image_url: `/images/${taskId}.png`
  });
  const doc = await getTask(taskId);
  if (!doc) throw new HttpError(500, "Task disappeared after generation");
  res.json(doc);
});

// --- List with pagination/filter/sort ---
app.get("/api/v1/fractals", requireAuth, async (req, res) => {
  const limit = requireInt(req.query.limit, "limit", { min: 1, max: 100, fallback: 20 });
  const offset = requireInt(req.query.offset, "offset", { min: 0, fallback: 0 });
  const status = req.query.status;
  if (status !== undefined && !STATUSES.includes(status)) {
    throw badRequest(`Unknown status "${status}"; expected one of ${STATUSES.join(", ")}`);
  }
  const sort = req.query.sort || "-createdAt";
  const sortField = String(sort).replace(/^[+-]/, "");
  if (!SORT_FIELDS.includes(sortField)) {
    throw badRequest(`Cannot sort by "${sortField}"; expected one of ${SORT_FIELDS.join(", ")}`);
  }
  const { total, items } = await listTasks({
    owner: req.user.username,
    isAdmin: req.user.role === "admin",
    status, limit, offset, sort
  });
  res.json({ total, limit, offset, items });
});

// --- Get image (explicit endpoint, though static /images also works) ---
app.get("/api/v1/fractals/:id/image", requireAuth, async (req, res, next) => {
  const t = await getTask(req.params.id);
  if (!t) return res.status(404).json({ error: "Not found" });
  const file = path.join(paths.IMG_DIR, `${t.id}.png`);
  res.sendFile(file, (err) => {
    if (!err) return;
    if (err.code === "ENOENT") return next(new HttpError(404, "File missing"));
    next(err);
  });
});

// --- Admin delete ---
app.delete("/api/v1/fractals/:id", requireAuth, requireAdmin, async (req, res) => {
  const t = await getTask(req.params.id);
  if (!t) return res.status(404).json({ error: "Not found" });
  const file = path.join(paths.IMG_DIR, `${t.id}.png`);
  try {
    fs.unlinkSync(file);
  } catch (e) {
    // A missing file is fine, anything else means the image is still on disk.
    if (e.code !== "ENOENT") throw new HttpError(500, "Could not delete image file", { cause: e });
  }
  await deleteTask(t.id);
  res.json({ deleted: t.id });
});

app.use(notFoundHandler);
app.use(errorHandler);

const server = app.listen(PORT, () => console.log(`API on http://127.0.0.1:${PORT}`));

server.on("error", (err) => {
  console.error(`[fatal] server could not listen on port ${PORT}:`, err);
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error("[fatal] unhandled promise rejection:", reason);
  process.exit(1);
});

process.on("uncaughtException", (err) => {
  console.error("[fatal] uncaught exception:", err);
  process.exit(1);
});

// small helper
function cryptoRandomId() {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

function requireNumber(value, name, { fallback }) {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) throw badRequest(`${name} must be a number, got "${value}"`);
  return n;
}

function requireInt(value, name, { min, max, fallback }) {
  const n = requireNumber(value, name, { fallback });
  if (!Number.isInteger(n)) throw badRequest(`${name} must be an integer, got "${value}"`);
  if (min !== undefined && n < min) throw badRequest(`${name} must be >= ${min}, got ${n}`);
  if (max !== undefined && n > max) throw badRequest(`${name} must be <= ${max}, got ${n}`);
  return n;
}
