import { scryptSync, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";

const roles = new Set(["admin", "user"]);
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXP_MINUTES = Number(process.env.JWT_EXP_MINUTES || 60);
const DUMMY_HASH = scryptSync("invalid-password", Buffer.alloc(16), 64);

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be set and at least 32 characters long");
}

if (!process.env.AUTH_USERS) {
  throw new Error("AUTH_USERS must be set to a JSON user map");
}

let users;
try {
  const parsed = JSON.parse(process.env.AUTH_USERS);
  if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") throw new Error();
  users = Object.fromEntries(Object.entries(parsed).map(([username, user]) => {
    if (!username || !user || typeof user !== "object" || Array.isArray(user) ||
        !roles.has(user.role) || typeof user.passwordHash !== "string") {
      throw new Error();
    }
    const match = /^scrypt:([0-9a-f]+):([0-9a-f]+)$/i.exec(user.passwordHash);
    if (!match || !match[1].length || !match[2].length ||
        match[1].length % 2 || match[2].length % 2) throw new Error();
    return [username, {
      role: user.role,
      salt: Buffer.from(match[1], "hex"),
      hash: Buffer.from(match[2], "hex")
    }];
  }));
  if (!Object.keys(users).length) throw new Error();
} catch {
  throw new Error("AUTH_USERS must be valid JSON mapping usernames to roles and scrypt password hashes");
}

function passwordMatches(password, user) {
  const value = typeof password === "string" ? password : "";
  const hash = user ? scryptSync(value, user.salt, user.hash.length) : scryptSync(value, Buffer.alloc(16), DUMMY_HASH.length);
  return timingSafeEqual(hash, user?.hash || DUMMY_HASH);
}

export function authenticate(username, password) {
  const user = typeof username === "string" ? users[username] : undefined;
  if (!passwordMatches(password, user)) return null;
  return user ? { username, role: user.role } : null;
}

export function issueToken(username, role) {
  return jwt.sign({ sub: username, role }, JWT_SECRET, { algorithm: "HS256", expiresIn: `${JWT_EXP_MINUTES}m` });
}

export function requireAuth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing token" });
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    req.user = { username: payload.sub, role: payload.role };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") return res.status(403).json({ error: "Admin only" });
  next();
}
