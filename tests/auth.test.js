const path = require("path");
const fs = require("fs");
const testDbFile = path.join(__dirname, "test.db");
process.env.DB_FILE = testDbFile;
process.env.SESSION_SECRET = "test-secret";
process.env.ADMIN_BOOTSTRAP_TOKEN = "test-bootstrap-token-0123456789-abcdefghijklmnopqrstuvwxyz";

const request = require("supertest");
const app = require("../src/server");
const db = require("../src/db");

async function csrfRequest(agent, method, url, body) {
  const tokenResponse = await agent.get("/api/auth/csrf");
  const req = agent[method](url).set("X-CSRF-Token", tokenResponse.body.csrfToken);
  return body === undefined ? req : req.send(body);
}

afterAll(() => {
  db.close();
  for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(testDbFile + suffix, { force: true });
});

beforeEach(() => {
  db.exec("DELETE FROM sessions; DELETE FROM audit_events; DELETE FROM ticket_history; DELETE FROM comments; DELETE FROM tickets; DELETE FROM users;");
});

describe("Authentication and CSRF protection", () => {
  test("register creates a normal account and starts a session", async () => {
    const agent = request.agent(app);
    const res = await csrfRequest(agent, "post", "/api/auth/register", {
      name: "Test User", email: "test@example.com", password: "password123",
    });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("test@example.com");
    expect(res.body.user.role).toBe("user");
    expect((await agent.get("/api/auth/me")).body.user.id).toBe(res.body.user.id);
  });

  test("public registration never grants administrator access", async () => {
    const agent = request.agent(app);
    const res = await csrfRequest(agent, "post", "/api/auth/register", {
      name: "First User", email: "first@example.com", password: "password123",
    });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("user");
  });

  test("first authenticated account can become administrator with bootstrap token", async () => {
    const agent = request.agent(app);
    await csrfRequest(agent, "post", "/api/auth/register", {
      name: "Initial Admin", email: "initial-admin@example.com", password: "password123",
    });
    const res = await csrfRequest(agent, "post", "/api/auth/bootstrap-admin", {
      token: "test-bootstrap-token-0123456789-abcdefghijklmnopqrstuvwxyz",
    });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("admin");
    expect(db.prepare("SELECT action FROM audit_events WHERE action = ?").get("admin.bootstrap_completed").action).toBe("admin.bootstrap_completed");
  });

  test("bootstrap cannot promote another account after an admin exists", async () => {
    const first = request.agent(app);
    await csrfRequest(first, "post", "/api/auth/register", {
      name: "Initial Admin", email: "initial-admin@example.com", password: "password123",
    });
    await csrfRequest(first, "post", "/api/auth/bootstrap-admin", {
      token: "test-bootstrap-token-0123456789-abcdefghijklmnopqrstuvwxyz",
    });
    const second = request.agent(app);
    await csrfRequest(second, "post", "/api/auth/register", {
      name: "Second User", email: "second@example.com", password: "password123",
    });
    const res = await csrfRequest(second, "post", "/api/auth/bootstrap-admin", {
      token: "test-bootstrap-token-0123456789-abcdefghijklmnopqrstuvwxyz",
    });
    expect(res.status).toBe(409);
    expect(db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get().count).toBe(1);
  });

  test("invalid bootstrap token is rejected", async () => {
    const agent = request.agent(app);
    await csrfRequest(agent, "post", "/api/auth/register", {
      name: "User", email: "user@example.com", password: "password123",
    });
    const res = await csrfRequest(agent, "post", "/api/auth/bootstrap-admin", { token: "wrong-token" });
    expect(res.status).toBe(403);
  });

  test("login with an incorrect password is refused", async () => {
    const agent = request.agent(app);
    await csrfRequest(agent, "post", "/api/auth/register", {
      name: "Test User", email: "test@example.com", password: "password123",
    });
    const res = await csrfRequest(agent, "post", "/api/auth/login", {
      email: "test@example.com", password: "wrong-password",
    });
    expect(res.status).toBe(401);
  });

  test("state-changing request without a token is rejected", async () => {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/register").send({
      name: "No Token", email: "no-token@example.com", password: "password123",
    });
    expect(res.status).toBe(403);
  });

  test("cross-origin state-changing request is rejected even with a valid token", async () => {
    const agent = request.agent(app);
    const token = await agent.get("/api/auth/csrf");
    const res = await agent.post("/api/auth/register")
      .set("Origin", "https://attacker.example")
      .set("X-CSRF-Token", token.body.csrfToken)
      .send({ name: "Attacker", email: "attacker@example.com", password: "password123" });
    expect(res.status).toBe(403);
  });

  test("session is stored in SQLite and remains readable through the session store", async () => {
    const agent = request.agent(app);
    const res = await csrfRequest(agent, "post", "/api/auth/register", {
      name: "Persistent User", email: "persistent@example.com", password: "password123",
    });
    expect(res.status).toBe(201);
    expect(db.prepare("SELECT COUNT(*) AS count FROM sessions").get().count).toBeGreaterThan(0);
    expect((await agent.get("/api/auth/me")).body.user.email).toBe("persistent@example.com");
  });
});
