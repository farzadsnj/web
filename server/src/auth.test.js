import { describe, it, expect, vi, beforeEach } from "vitest";
import jwt from "jsonwebtoken";
import { USERS, issueToken, requireAuth, requireAdmin } from "./auth.js";

const SECRET = process.env.JWT_SECRET || "dev-secret";

function mockRes() {
  const res = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
  vi.spyOn(res, "status");
  vi.spyOn(res, "json");
  return res;
}

describe("USERS", () => {
  it("exposes an admin and a regular user", () => {
    expect(USERS.alice).toEqual({ password: "alice123", role: "admin" });
    expect(USERS.bob).toEqual({ password: "bob123", role: "user" });
  });
});

describe("issueToken", () => {
  it("signs a token carrying the username and role", () => {
    const payload = jwt.verify(issueToken("alice", "admin"), SECRET);
    expect(payload.sub).toBe("alice");
    expect(payload.role).toBe("admin");
  });

  it("sets an expiry in the future", () => {
    const payload = jwt.verify(issueToken("bob", "user"), SECRET);
    expect(payload.exp).toBeGreaterThan(payload.iat);
  });
});

describe("requireAuth", () => {
  let res;
  let next;

  beforeEach(() => {
    res = mockRes();
    next = vi.fn();
  });

  it("populates req.user for a valid bearer token", () => {
    const req = { headers: { authorization: `Bearer ${issueToken("alice", "admin")}` } };
    requireAuth(req, res, next);
    expect(req.user).toEqual({ username: "alice", role: "admin" });
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("rejects a request without an Authorization header", () => {
    requireAuth({ headers: {} }, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: "Missing token" });
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects a header that is not a bearer token", () => {
    requireAuth({ headers: { authorization: "Basic abc" } }, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: "Missing token" });
  });

  it("rejects a token signed with the wrong secret", () => {
    const token = jwt.sign({ sub: "eve", role: "admin" }, "not-the-secret");
    requireAuth({ headers: { authorization: `Bearer ${token}` } }, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: "Invalid or expired token" });
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects an expired token", () => {
    const token = jwt.sign({ sub: "bob", role: "user" }, SECRET, { expiresIn: "-1s" });
    requireAuth({ headers: { authorization: `Bearer ${token}` } }, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: "Invalid or expired token" });
  });
});

describe("requireAdmin", () => {
  let res;
  let next;

  beforeEach(() => {
    res = mockRes();
    next = vi.fn();
  });

  it("lets admins through", () => {
    requireAdmin({ user: { username: "alice", role: "admin" } }, res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("blocks non-admins", () => {
    requireAdmin({ user: { username: "bob", role: "user" } }, res, next);
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({ error: "Admin only" });
    expect(next).not.toHaveBeenCalled();
  });

  it("blocks unauthenticated requests", () => {
    requireAdmin({}, res, next);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });
});
