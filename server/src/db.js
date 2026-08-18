import Datastore from "nedb-promises";
import fs from "fs";
import path from "path";

const DATA_DIR = path.resolve(process.cwd(), "data");
const IMG_DIR = path.join(DATA_DIR, "images");
try {
  fs.mkdirSync(IMG_DIR, { recursive: true });
} catch (e) {
  throw new Error(`Could not create image directory ${IMG_DIR}`, { cause: e });
}

export const paths = { DATA_DIR, IMG_DIR };

export const Tasks = Datastore.create({
  filename: path.join(DATA_DIR, "tasks.db"),
  autoload: true,
  timestampData: true
});

// Simple helpers
export async function createTask(doc) {
  return Tasks.insert(doc);
}
export async function updateTask(id, updates) {
  const affected = await Tasks.update({ id }, { $set: updates });
  if (!affected) throw new Error(`Cannot update task ${id}: no such task`);
  return affected;
}
export async function getTask(id) {
  return Tasks.findOne({ id });
}
export async function deleteTask(id) {
  const removed = await Tasks.remove({ id }, {});
  if (!removed) throw new Error(`Cannot delete task ${id}: no such task`);
  return removed;
}
export async function listTasks({ owner, isAdmin, status, limit = 20, offset = 0, sort = "-createdAt" }) {
  const q = {};
  if (!isAdmin && owner) q.user = owner;
  if (status) q.status = status;
  const dir = sort.startsWith("-") ? -1 : 1;
  const field = sort.replace(/^[+-]/, "");
  const sortObj = { [field || "createdAt"]: dir };
  const total = await Tasks.count(q);
  const items = await Tasks.find(q).sort(sortObj).skip(offset).limit(limit);
  return { total, items };
}
