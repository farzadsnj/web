import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import fs from "fs";
import fsp from "fs/promises";
import os from "os";
import path from "path";
import request from "supertest";
import { PNG } from "pngjs";

// Keep the routes fast: the real renderer is CPU bound and covered by compute.test.js.
vi.mock("./compute.js", () => ({
  generateFractalPNG: vi.fn(async ({ width, height, outPath }) => {
    const png = new PNG({ width, height });
    await fsp.writeFile(outPath, PNG.sync.write(png, { colorType: 2 }));
  })
}));

let app;
let db;
let compute;
let tmpDir;
const originalCwd = process.cwd();

const token = async (username, password) => {
  const res = await request(app).post("/login").send({ username, password });
  return res.body.access_token;
};

beforeAll(async () => {
  // db.js resolves its data directory from the cwd at import time.
  tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "fractal-app-"));
  process.chdir(tmpDir);
  db = await import("./db.js");
  compute = await import("./compute.js");
  const { createApp } = await import("./app.js");
  app = createApp({ logger: null });
});

afterAll(async () => {
  process.chdir(originalCwd);
  await fsp.rm(tmpDir, { recursive: true, force: true });
});

beforeEach(async () => {
  vi.clearAllMocks();
  await db.Tasks.remove({}, { multi: true });
});

describe("GET /api/v1/health", () => {
  it("reports the service as up", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.service).toBe("fractal");
    expect(Number.isNaN(Date.parse(res.body.time))).toBe(false);
  });
});

describe("POST /login", () => {
  it("returns a bearer token for valid credentials", async () => {
    const res = await request(app).post("/login").send({ username: "bob", password: "bob123" });
    expect(res.status).toBe(200);
    expect(res.body.token_type).toBe("bearer");
    expect(typeof res.body.access_token).toBe("string");
  });

  it("rejects a wrong password", async () => {
    const res = await request(app).post("/login").send({ username: "bob", password: "nope" });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Invalid credentials" });
  });

  it("rejects an unknown user", async () => {
    const res = await request(app).post("/login").send({ username: "eve", password: "x" });
    expect(res.status).toBe(401);
  });

  it("rejects an empty body", async () => {
    const res = await request(app).post("/login").send({});
    expect(res.status).toBe(401);
  });
});

describe("POST /api/v1/fractals/generate", () => {
  it("requires authentication", async () => {
    const res = await request(app).post("/api/v1/fractals/generate").send({});
    expect(res.status).toBe(401);
  });

  it("stores a completed task, writes the image and echoes the task", async () => {
    const res = await request(app)
      .post("/api/v1/fractals/generate")
      .set("Authorization", `Bearer ${await token("bob", "bob123")}`)
      .send({ width: 8, height: 6, max_iter: 10, fractal: "julia" });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("COMPLETED");
    expect(res.body.user).toBe("bob");
    expect(res.body.image_url).toBe(`/images/${res.body.id}.png`);
    expect(res.body.duration_ms).toBeGreaterThanOrEqual(0);
    expect(fs.existsSync(path.join(db.paths.IMG_DIR, `${res.body.id}.png`))).toBe(true);
    expect((await db.getTask(res.body.id)).status).toBe("COMPLETED");
  });

  it("applies the documented defaults and forwards the parameters to the renderer", async () => {
    const res = await request(app)
      .post("/api/v1/fractals/generate")
      .set("Authorization", `Bearer ${await token("bob", "bob123")}`)
      .send({ width: 8, height: 6, max_iter: 10, zoom: 2, x_center: 0.1 });

    expect(res.body.width).toBe(8);
    expect(compute.generateFractalPNG).toHaveBeenCalledOnce();
    expect(compute.generateFractalPNG.mock.calls[0][0]).toMatchObject({
      kind: "mandelbrot",
      width: 8,
      height: 6,
      maxIter: 10,
      zoom: 2,
      xCenter: 0.1,
      yCenter: 0,
      juliaRe: 0.285,
      juliaIm: 0.01
    });
  });

  it("marks the task FAILED when rendering throws", async () => {
    compute.generateFractalPNG.mockRejectedValueOnce(new Error("boom"));
    const res = await request(app)
      .post("/api/v1/fractals/generate")
      .set("Authorization", `Bearer ${await token("bob", "bob123")}`)
      .send({ width: 8, height: 6, max_iter: 10 });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Processing failed" });
    const [task] = await db.Tasks.find({});
    expect(task.status).toBe("FAILED");
    expect(task.completedAt).toBeTruthy();
  });
});

describe("GET /api/v1/fractals", () => {
  beforeEach(async () => {
    await db.createTask({ id: "b1", user: "bob", status: "COMPLETED", createdAt: "2024-01-01T00:00:00.000Z" });
    await db.createTask({ id: "b2", user: "bob", status: "FAILED", createdAt: "2024-01-02T00:00:00.000Z" });
    await db.createTask({ id: "a1", user: "alice", status: "COMPLETED", createdAt: "2024-01-03T00:00:00.000Z" });
  });

  it("requires authentication", async () => {
    expect((await request(app).get("/api/v1/fractals")).status).toBe(401);
  });

  it("returns only the caller's tasks for a regular user", async () => {
    const res = await request(app)
      .get("/api/v1/fractals")
      .set("Authorization", `Bearer ${await token("bob", "bob123")}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 2, limit: 20, offset: 0 });
    expect(res.body.items.map((t) => t.id)).toEqual(["b2", "b1"]);
  });

  it("returns every task for an admin", async () => {
    const res = await request(app)
      .get("/api/v1/fractals")
      .set("Authorization", `Bearer ${await token("alice", "alice123")}`);

    expect(res.body.total).toBe(3);
  });

  it("honours status, sort and pagination query parameters", async () => {
    const res = await request(app)
      .get("/api/v1/fractals?status=COMPLETED&sort=createdAt&limit=1&offset=0")
      .set("Authorization", `Bearer ${await token("alice", "alice123")}`);

    expect(res.body).toMatchObject({ total: 2, limit: 1, offset: 0 });
    expect(res.body.items.map((t) => t.id)).toEqual(["b1"]);
  });

  it("clamps the limit to at most 100 and the offset to at least 0", async () => {
    const res = await request(app)
      .get("/api/v1/fractals?limit=5000&offset=-10")
      .set("Authorization", `Bearer ${await token("alice", "alice123")}`);

    expect(res.body.limit).toBe(100);
    expect(res.body.offset).toBe(0);
  });

  it("clamps a zero limit up to 1", async () => {
    const res = await request(app)
      .get("/api/v1/fractals?limit=0")
      .set("Authorization", `Bearer ${await token("alice", "alice123")}`);

    expect(res.body.limit).toBe(1);
    expect(res.body.items).toHaveLength(1);
  });
});

describe("GET /api/v1/fractals/:id/image", () => {
  it("requires authentication", async () => {
    expect((await request(app).get("/api/v1/fractals/x/image")).status).toBe(401);
  });

  it("serves the rendered PNG", async () => {
    const auth = `Bearer ${await token("bob", "bob123")}`;
    const created = await request(app)
      .post("/api/v1/fractals/generate")
      .set("Authorization", auth)
      .send({ width: 8, height: 6, max_iter: 10 });

    const res = await request(app).get(`/api/v1/fractals/${created.body.id}/image`).set("Authorization", auth);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/png");
  });

  it("404s for an unknown task", async () => {
    const res = await request(app)
      .get("/api/v1/fractals/missing/image")
      .set("Authorization", `Bearer ${await token("bob", "bob123")}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });

  it("404s when the task exists but its file is gone", async () => {
    await db.createTask({ id: "orphan", user: "bob", status: "COMPLETED" });
    const res = await request(app)
      .get("/api/v1/fractals/orphan/image")
      .set("Authorization", `Bearer ${await token("bob", "bob123")}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "File missing" });
  });
});

describe("DELETE /api/v1/fractals/:id", () => {
  it("requires authentication", async () => {
    expect((await request(app).delete("/api/v1/fractals/x")).status).toBe(401);
  });

  it("forbids non-admins", async () => {
    await db.createTask({ id: "b1", user: "bob", status: "COMPLETED" });
    const res = await request(app)
      .delete("/api/v1/fractals/b1")
      .set("Authorization", `Bearer ${await token("bob", "bob123")}`);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Admin only" });
    expect(await db.getTask("b1")).not.toBeNull();
  });

  it("deletes the task and its image for an admin", async () => {
    const adminAuth = `Bearer ${await token("alice", "alice123")}`;
    const created = await request(app)
      .post("/api/v1/fractals/generate")
      .set("Authorization", adminAuth)
      .send({ width: 8, height: 6, max_iter: 10 });
    const file = path.join(db.paths.IMG_DIR, `${created.body.id}.png`);

    const res = await request(app).delete(`/api/v1/fractals/${created.body.id}`).set("Authorization", adminAuth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ deleted: created.body.id });
    expect(fs.existsSync(file)).toBe(false);
    expect(await db.getTask(created.body.id)).toBeNull();
  });

  it("deletes a task whose image is already gone", async () => {
    await db.createTask({ id: "orphan", user: "bob", status: "COMPLETED" });
    const res = await request(app)
      .delete("/api/v1/fractals/orphan")
      .set("Authorization", `Bearer ${await token("alice", "alice123")}`);

    expect(res.status).toBe(200);
    expect(await db.getTask("orphan")).toBeNull();
  });

  it("404s for an unknown task", async () => {
    const res = await request(app)
      .delete("/api/v1/fractals/missing")
      .set("Authorization", `Bearer ${await token("alice", "alice123")}`);
    expect(res.status).toBe(404);
  });
});
