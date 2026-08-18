import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import fs from "fs";
import fsp from "fs/promises";
import os from "os";
import path from "path";

let db;
let tmpDir;
const originalCwd = process.cwd();

beforeAll(async () => {
  // db.js resolves its data directory from the cwd at import time.
  tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "fractal-db-"));
  process.chdir(tmpDir);
  db = await import("./db.js");
});

afterAll(async () => {
  process.chdir(originalCwd);
  await fsp.rm(tmpDir, { recursive: true, force: true });
});

beforeEach(async () => {
  await db.Tasks.remove({}, { multi: true });
});

const task = (id, extra = {}) => ({
  id,
  user: "bob",
  status: "COMPLETED",
  createdAt: "2024-01-01T00:00:00.000Z",
  ...extra
});

describe("paths", () => {
  it("puts the image directory inside the data directory and creates it", () => {
    expect(db.paths.DATA_DIR).toBe(path.join(tmpDir, "data"));
    expect(db.paths.IMG_DIR).toBe(path.join(tmpDir, "data", "images"));
    expect(fs.existsSync(db.paths.IMG_DIR)).toBe(true);
  });
});

describe("createTask / getTask", () => {
  it("stores a task and reads it back by id", async () => {
    const inserted = await db.createTask(task("a1"));
    expect(inserted.id).toBe("a1");
    const found = await db.getTask("a1");
    expect(found.user).toBe("bob");
    expect(found.createdAt).toBe("2024-01-01T00:00:00.000Z");
  });

  it("returns null for an unknown id", async () => {
    expect(await db.getTask("nope")).toBeNull();
  });
});

describe("updateTask", () => {
  it("merges updates into the existing task", async () => {
    await db.createTask(task("a1", { status: "IN_PROGRESS" }));
    const updated = await db.updateTask("a1", { status: "COMPLETED", duration_ms: 42 });
    expect(updated).toBe(1);
    const found = await db.getTask("a1");
    expect(found.status).toBe("COMPLETED");
    expect(found.duration_ms).toBe(42);
    expect(found.user).toBe("bob");
  });

  it("updates nothing when the id is unknown", async () => {
    expect(await db.updateTask("nope", { status: "FAILED" })).toBe(0);
  });
});

describe("deleteTask", () => {
  it("removes the task", async () => {
    await db.createTask(task("a1"));
    expect(await db.deleteTask("a1")).toBe(1);
    expect(await db.getTask("a1")).toBeNull();
  });

  it("removes nothing when the id is unknown", async () => {
    expect(await db.deleteTask("nope")).toBe(0);
  });
});

describe("listTasks", () => {
  beforeEach(async () => {
    await db.createTask(task("b1", { user: "bob", status: "COMPLETED", createdAt: "2024-01-01T00:00:00.000Z", duration_ms: 300 }));
    await db.createTask(task("b2", { user: "bob", status: "FAILED", createdAt: "2024-01-02T00:00:00.000Z", duration_ms: 100 }));
    await db.createTask(task("b3", { user: "bob", status: "COMPLETED", createdAt: "2024-01-03T00:00:00.000Z", duration_ms: 200 }));
    await db.createTask(task("a1", { user: "alice", status: "COMPLETED", createdAt: "2024-01-04T00:00:00.000Z", duration_ms: 50 }));
  });

  it("scopes results to the owner for non-admins", async () => {
    const { total, items } = await db.listTasks({ owner: "bob", isAdmin: false });
    expect(total).toBe(3);
    expect(items.every((t) => t.user === "bob")).toBe(true);
  });

  it("returns every task for admins", async () => {
    const { total, items } = await db.listTasks({ owner: "alice", isAdmin: true });
    expect(total).toBe(4);
    expect(items).toHaveLength(4);
  });

  it("returns every task when no owner is given", async () => {
    const { total } = await db.listTasks({ isAdmin: false });
    expect(total).toBe(4);
  });

  it("filters by status", async () => {
    const { total, items } = await db.listTasks({ owner: "bob", isAdmin: false, status: "COMPLETED" });
    expect(total).toBe(2);
    expect(items.map((t) => t.id).sort()).toEqual(["b1", "b3"]);
  });

  it("sorts newest first by default", async () => {
    const { items } = await db.listTasks({ isAdmin: true });
    expect(items.map((t) => t.id)).toEqual(["a1", "b3", "b2", "b1"]);
  });

  it("sorts ascending when the field has no minus prefix", async () => {
    const { items } = await db.listTasks({ isAdmin: true, sort: "createdAt" });
    expect(items.map((t) => t.id)).toEqual(["b1", "b2", "b3", "a1"]);
  });

  it("sorts on an arbitrary field", async () => {
    const { items } = await db.listTasks({ isAdmin: true, sort: "-duration_ms" });
    expect(items.map((t) => t.duration_ms)).toEqual([300, 200, 100, 50]);
  });

  it("supports a leading plus in the sort spec", async () => {
    const { items } = await db.listTasks({ isAdmin: true, sort: "+duration_ms" });
    expect(items.map((t) => t.duration_ms)).toEqual([50, 100, 200, 300]);
  });

  it("paginates with limit and offset while reporting the full total", async () => {
    const { total, items } = await db.listTasks({ isAdmin: true, limit: 2, offset: 1 });
    expect(total).toBe(4);
    expect(items.map((t) => t.id)).toEqual(["b3", "b2"]);
  });

  it("returns an empty page past the end of the results", async () => {
    const { total, items } = await db.listTasks({ isAdmin: true, offset: 100 });
    expect(total).toBe(4);
    expect(items).toEqual([]);
  });
});
