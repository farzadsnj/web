import { getTask } from "./db.js";

export function clampInt(value, { min, max, fallback }) {
  const n = Number(value ?? fallback);
  return Math.max(min, Math.min(max, Number.isFinite(n) ? n : fallback));
}

export function nowIso() {
  return new Date().toISOString();
}

export function randomId() {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Loads req.params.id into req.task, or answers 404
export async function loadTask(req, res, next) {
  const task = await getTask(req.params.id);
  if (!task) return res.status(404).json({ error: "Not found" });
  req.task = task;
  next();
}
