import fs from "fs";
import path from "path";
import { paths } from "./db.js";

export function imagePath(taskId) {
  return path.join(paths.IMG_DIR, `${taskId}.png`);
}

export function imageUrl(taskId) {
  return `/images/${taskId}.png`;
}

export function imageExists(taskId) {
  return fs.existsSync(imagePath(taskId));
}

export function removeImage(taskId) {
  try {
    const file = imagePath(taskId);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch {
    // best effort cleanup
  }
}
