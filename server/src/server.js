import "dotenv/config";
import express from "express";
import cors from "cors";
import morgan from "morgan";
import { issueToken, USERS, requireAuth, requireAdmin } from "./auth.js";
import { generateFractalPNG } from "./compute.js";
import { paths, createTask, updateTask, getTask, deleteTask, listTasks } from "./db.js";
import { imageExists, imagePath, imageUrl, removeImage } from "./images.js";
import { clampInt, loadTask, nowIso, randomId } from "./http.js";

const app = express();
const PORT = Number(process.env.PORT || 8000);

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(morgan("dev"));

// Serve images statically
app.use("/images", express.static(paths.IMG_DIR));

// Health
app.get("/api/v1/health", (req, res) => {
  res.json({ ok: true, service: "fractal", time: nowIso() });
});

// --- Auth (hard-coded users) ---
app.post("/login", (req, res) => {
  const { username, password } = req.body || {};
  const u = USERS[username];
  if (!u || u.password !== password) return res.status(401).json({ error: "Invalid credentials" });
  const token = issueToken(username, u.role);
  res.json({ access_token: token, token_type: "bearer" });
});

// --- Generate (CPU-intensive) ---
app.post("/api/v1/fractals/generate", requireAuth, async (req, res) => {
  const p = req.body || {};
  const taskId = randomId();

  const baseDoc = {
    id: taskId,
    user: req.user.username,
    role: req.user.role,
    status: "IN_PROGRESS",
    createdAt: nowIso(),
    width: p.width ?? 1920,
    height: p.height ?? 1080,
    max_iter: p.max_iter ?? 3000,
    params: p
  };
  await createTask(baseDoc);

  const started = performance.now();
  try {
    await generateFractalPNG({
      kind: p.fractal || "mandelbrot",
      width: baseDoc.width,
      height: baseDoc.height,
      maxIter: baseDoc.max_iter,
      zoom: p.zoom ?? 1.0,
      xCenter: p.x_center ?? -0.5,
      yCenter: p.y_center ?? 0.0,
      juliaRe: p.julia_c_re ?? 0.285,
      juliaIm: p.julia_c_im ?? 0.01,
      outPath: imagePath(taskId)
    });
    const duration_ms = Math.round(performance.now() - started);
    await updateTask(taskId, {
      status: "COMPLETED",
      completedAt: nowIso(),
      duration_ms,
      image_url: imageUrl(taskId)
    });
    const doc = await getTask(taskId);
    res.json(doc);
  } catch {
    await updateTask(taskId, { status: "FAILED", completedAt: nowIso() });
    res.status(500).json({ error: "Processing failed" });
  }
});

// --- List with pagination/filter/sort ---
app.get("/api/v1/fractals", requireAuth, async (req, res) => {
  const limit = clampInt(req.query.limit, { min: 1, max: 100, fallback: 20 });
  const offset = clampInt(req.query.offset, { min: 0, max: Number.MAX_SAFE_INTEGER, fallback: 0 });
  const status = req.query.status;
  const sort = req.query.sort || "-createdAt";
  const { total, items } = await listTasks({
    owner: req.user.username,
    isAdmin: req.user.role === "admin",
    status, limit, offset, sort
  });
  res.json({ total, limit, offset, items });
});

// --- Get image (explicit endpoint, though static /images also works) ---
app.get("/api/v1/fractals/:id/image", requireAuth, loadTask, (req, res) => {
  if (!imageExists(req.task.id)) return res.status(404).json({ error: "File missing" });
  res.sendFile(imagePath(req.task.id));
});

// --- Admin delete ---
app.delete("/api/v1/fractals/:id", requireAuth, requireAdmin, loadTask, async (req, res) => {
  removeImage(req.task.id);
  await deleteTask(req.task.id);
  res.json({ deleted: req.task.id });
});

app.listen(PORT, () => console.log(`API on http://127.0.0.1:${PORT}`));
