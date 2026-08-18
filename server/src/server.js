import "dotenv/config";
import { randomBytes } from "node:crypto";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import morgan from "morgan";
import fs from "fs";
import path from "path";
import { authenticate, issueToken, requireAuth, requireAdmin } from "./auth.js";
import { generateFractalPNG } from "./compute.js";
import { paths, createTask, updateTask, getTask, deleteTask, listTasks } from "./db.js";

const app = express();
app.set("query parser", "extended");
const PORT = Number(process.env.PORT || 8000);
const corsOrigins = (process.env.CORS_ORIGINS || "http://localhost:5173")
  .split(",").map((origin) => origin.trim()).filter(Boolean);
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 });
const generateLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 });

app.disable("x-powered-by");
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || corsOrigins.includes(origin)) return callback(null, true);
    callback(new Error("Origin not allowed"));
  },
  methods: ["GET", "POST", "DELETE", "OPTIONS"],
  credentials: false
}));
app.use(express.json({ limit: "100kb" }));
app.use(morgan("dev"));

// Health
app.get("/api/v1/health", (req, res) => {
  res.json({ ok: true, service: "fractal", time: new Date().toISOString() });
});

app.post("/login", loginLimiter, (req, res) => {
  const { username, password } = req.body || {};
  const user = authenticate(username, password);
  if (!user) return res.status(401).json({ error: "Invalid credentials" });
  const token = issueToken(user.username, user.role);
  res.json({ access_token: token, token_type: "bearer" });
});

app.post("/api/v1/fractals/generate", requireAuth, generateLimiter, async (req, res) => {
  const p = validateParams(req.body);
  if (p.error) return res.status(400).json({ error: p.error });
  const params = p.value;
  const taskId = cryptoRandomId();
  const outfile = path.join(paths.IMG_DIR, `${taskId}.png`);

  const baseDoc = {
    id: taskId,
    user: req.user.username,
    role: req.user.role,
    status: "IN_PROGRESS",
    createdAt: new Date().toISOString(),
    width: params.width,
    height: params.height,
    max_iter: params.max_iter,
    params
  };
  await createTask(baseDoc);

  const started = performance.now();
  try {
    await generateFractalPNG({
      kind: params.fractal,
      width: baseDoc.width,
      height: baseDoc.height,
      maxIter: baseDoc.max_iter,
      zoom: params.zoom,
      xCenter: params.x_center,
      yCenter: params.y_center,
      juliaRe: params.julia_c_re,
      juliaIm: params.julia_c_im,
      outPath: outfile
    });
    const duration_ms = Math.round(performance.now() - started);
    await updateTask(taskId, {
      status: "COMPLETED",
      completedAt: new Date().toISOString(),
      duration_ms,
      image_exists: true
    });
    const doc = await getTask(taskId);
    res.json(doc);
  } catch {
    await updateTask(taskId, { status: "FAILED", completedAt: new Date().toISOString() });
    res.status(500).json({ error: "Processing failed" });
  }
});

// --- List with pagination/filter/sort ---
app.get("/api/v1/fractals", requireAuth, async (req, res) => {
  const limitValue = queryNumber(req.query.limit, 20);
  const offsetValue = queryNumber(req.query.offset, 0);
  const status = req.query.status;
  const sort = req.query.sort || "-createdAt";
  if (limitValue === null) return res.status(400).json({ error: "limit must be an integer" });
  if (offsetValue === null) return res.status(400).json({ error: "offset must be an integer" });
  if (status !== undefined && (typeof status !== "string" ||
      !["IN_PROGRESS", "COMPLETED", "FAILED"].includes(status))) {
    return res.status(400).json({ error: "status must be IN_PROGRESS, COMPLETED, or FAILED" });
  }
  if (typeof sort !== "string" || !/^-?(createdAt|duration_ms|max_iter|status)$/.test(sort)) {
    return res.status(400).json({ error: "sort is not allowed" });
  }
  const limit = Math.max(1, Math.min(100, limitValue));
  const offset = Math.max(0, offsetValue);
  const { total, items } = await listTasks({
    owner: req.user.username,
    isAdmin: req.user.role === "admin",
    status, limit, offset, sort
  });
  res.json({ total, limit, offset, items });
});

app.get("/api/v1/fractals/:id/image", requireAuth, async (req, res) => {
  const t = await getTask(req.params.id);
  if (!t || (req.user.role !== "admin" && t.user !== req.user.username)) {
    return res.status(404).json({ error: "Not found" });
  }
  const file = path.join(paths.IMG_DIR, `${t.id}.png`);
  if (!fs.existsSync(file)) return res.status(404).json({ error: "File missing" });
  res.sendFile(file);
});

// --- Admin delete ---
app.delete("/api/v1/fractals/:id", requireAuth, requireAdmin, async (req, res) => {
  const t = await getTask(req.params.id);
  if (!t) return res.status(404).json({ error: "Not found" });
  const file = path.join(paths.IMG_DIR, `${t.id}.png`);
  try { fs.existsSync(file) && fs.unlinkSync(file); } catch {
    return res.status(500).json({ error: "Delete failed" });
  }
  await deleteTask(t.id);
  res.json({ deleted: t.id });
});

app.listen(PORT, () => console.log(`API on http://127.0.0.1:${PORT}`));

function cryptoRandomId() {
  return randomBytes(16)
    .toJSON().data
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

function queryNumber(value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^-?\d+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

function validateParams(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "body must be an object" };
  }
  const value = {
    fractal: body.fractal === undefined ? "mandelbrot" : body.fractal,
    width: body.width === undefined ? 1920 : body.width,
    height: body.height === undefined ? 1080 : body.height,
    max_iter: body.max_iter === undefined ? 3000 : body.max_iter,
    zoom: body.zoom === undefined ? 1 : body.zoom,
    x_center: body.x_center === undefined ? -0.5 : body.x_center,
    y_center: body.y_center === undefined ? 0 : body.y_center,
    julia_c_re: body.julia_c_re === undefined ? 0.285 : body.julia_c_re,
    julia_c_im: body.julia_c_im === undefined ? 0.01 : body.julia_c_im
  };
  if (!["mandelbrot", "julia"].includes(value.fractal)) {
    return { error: "fractal must be mandelbrot or julia" };
  }
  for (const field of ["width", "height"]) {
    if (!Number.isInteger(value[field]) || value[field] < 1 || value[field] > 2048) {
      return { error: `${field} must be an integer from 1 to 2048` };
    }
  }
  if (value.width * value.height > 4_000_000) {
    return { error: "width and height exceed the total pixel limit" };
  }
  if (!Number.isInteger(value.max_iter) || value.max_iter < 1 || value.max_iter > 5000) {
    return { error: "max_iter must be an integer from 1 to 5000" };
  }
  if (!Number.isFinite(value.zoom) || value.zoom <= 0 || value.zoom > 1000) {
    return { error: "zoom must be finite, greater than 0, and at most 1000" };
  }
  for (const field of ["x_center", "y_center", "julia_c_re", "julia_c_im"]) {
    if (!Number.isFinite(value[field]) || Math.abs(value[field]) > 4) {
      return { error: `${field} must be finite and between -4 and 4` };
    }
  }
  return { value };
}
