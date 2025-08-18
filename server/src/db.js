import Datastore from "nedb-promises";
import fs from "fs";
import path from "path";

const DATA_DIR = path.resolve(process.cwd(), "data");
const IMG_DIR = path.join(DATA_DIR, "images");
fs.mkdirSync(IMG_DIR, { recursive: true });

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
  return Tasks.update({ id }, { $set: updates });
}
export async function getTask(id) {
  return Tasks.findOne({ id });
}
export async function deleteTask(id) {
  return Tasks.remove({ id }, {});
}
export async function listTasks({ owner, isAdmin, status, limit = 20, offset = 0, sort = "-createdAt" }) {
  const q = {};
  if (!isAdmin && owner) q.user = owner;
  if (status) q.status = status;
  const dir = sort.startsWith("-") ? -1 : 1;
  const field = sort.replace(/^[+-]/, "");
  const sortObj = { [field || "createdAt"]: dir };
  const total = await Tasks.count(q);
  const items = await Tasks.cfind(q).sort(sortObj).skip(offset).limit(limit).exec();
  return { total, items };
}
