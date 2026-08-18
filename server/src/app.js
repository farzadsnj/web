import express from "express";
import cors from "cors";
import morgan from "morgan";
import fs from "fs";
import path from "path";
import { issueToken, USERS, requireAuth, requireAdmin } from "./auth.js";
import { generateFractalPNG } from "./compute.js";
import { paths, createTask, updateTask, getTask, deleteTask, listTasks } from "./db.js";

export function createApp({ logger = "dev" } = {}) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "10mb" }));
  if (logger) app.use(morgan(logger));

  // Serve images statically
  app.use("/images", express.static(paths.IMG_DIR));

  // Health
  app.get("/api/v1/health", (req, res) => {
    res.json({ ok: true, service: "fractal", time: new Date().toISOString() });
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
    const taskId = cryptoRandomId();
    const outfile = path.join(paths.IMG_DIR, `${taskId}.png`);

    const baseDoc = {
      id: taskId,
      user: req.user.username,
      role: req.user.role,
      status: "IN_PROGRESS",
      createdAt: new Date().toISOString(),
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
        outPath: outfile
      });
      const duration_ms = Math.round(performance.now() - started);
      await updateTask(taskId, {
        status: "COMPLETED",
        completedAt: new Date().toISOString(),
        duration_ms,
        image_url: `/images/${taskId}.png`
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
    const limit = Math.max(1, Math.min(100, Number(req.query.limit ?? 20)));
    const offset = Math.max(0, Number(req.query.offset ?? 0));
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
  app.get("/api/v1/fractals/:id/image", requireAuth, async (req, res) => {
    const t = await getTask(req.params.id);
    if (!t) return res.status(404).json({ error: "Not found" });
    const file = path.join(paths.IMG_DIR, `${t.id}.png`);
    if (!fs.existsSync(file)) return res.status(404).json({ error: "File missing" });
    res.sendFile(file);
  });

  // --- Admin delete ---
  app.delete("/api/v1/fractals/:id", requireAuth, requireAdmin, async (req, res) => {
    const t = await getTask(req.params.id);
    if (!t) return res.status(404).json({ error: "Not found" });
    const file = path.join(paths.IMG_DIR, `${t.id}.png`);
    try { fs.existsSync(file) && fs.unlinkSync(file); } catch { /* the image is already gone */ }
    await deleteTask(t.id);
    res.json({ deleted: t.id });
  });

  return app;
}

// small helper
function cryptoRandomId() {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map(b => b.toString(16).padStart(2, "0")).join("");
}
