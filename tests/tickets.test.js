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

async function registerAgent(name, email, { admin = false } = {}) {
  const agent = request.agent(app);
  await csrfRequest(agent, "post", "/api/auth/register", { name, email, password: "password123" });
  if (admin) {
    const result = await csrfRequest(agent, "post", "/api/auth/bootstrap-admin", {
      token: "test-bootstrap-token-0123456789-abcdefghijklmnopqrstuvwxyz",
    });
    if (result.status !== 200) throw new Error("Could not bootstrap test admin");
  }
  return agent;
}

function anyCategoryId() {
  return db.prepare("SELECT id FROM categories LIMIT 1").get().id;
}

function createTicket(agent) {
  return csrfRequest(agent, "post", "/api/tickets", {
    title: "Printer problem",
    description: "The printer is offline",
    category_id: anyCategoryId(),
    priority: "medium",
  });
}

describe("Tickets and access rules", () => {
  test("a user can create a ticket", async () => {
    await registerAgent("Admin User", "admin@example.com", { admin: true });
    const user = await registerAgent("Normal User", "user@example.com");
    const res = await createTicket(user);
    expect(res.status).toBe(201);
    expect(res.body.id).toBeDefined();
  });

  test("a user cannot open a ticket created by another user", async () => {
    await registerAgent("Admin User", "admin@example.com", { admin: true });
    const owner = await registerAgent("Owner", "owner@example.com");
    const other = await registerAgent("Other", "other@example.com");
    const created = await createTicket(owner);
    const res = await other.get("/api/tickets/" + created.body.id);
    expect(res.status).toBe(404);
  });

  test("a user only sees their own tickets in the list", async () => {
    await registerAgent("Admin User", "admin@example.com", { admin: true });
    const owner = await registerAgent("Owner", "owner@example.com");
    const other = await registerAgent("Other", "other@example.com");
    await createTicket(owner);
    await createTicket(other);
    const res = await owner.get("/api/tickets");
    expect(res.body).toHaveLength(1);
    expect(res.headers["x-total-count"]).toBe("1");
  });

  test("staff can see every ticket", async () => {
    const admin = await registerAgent("Admin User", "admin@example.com", { admin: true });
    const user = await registerAgent("Normal User", "user@example.com");
    await createTicket(user);
    const res = await admin.get("/api/tickets");
    expect(res.body).toHaveLength(1);
    expect(res.headers["x-total-count"]).toBe("1");
  });

  test("a technician can update a ticket with a valid CSRF token", async () => {
    const requester = await registerAgent("Requester", "requester@example.com");
    const technician = await registerAgent("Technician", "technician@example.com");
    db.prepare("UPDATE users SET role = 'technician' WHERE email = ?").run("technician@example.com");
    const created = await createTicket(requester);
    const res = await csrfRequest(technician, "patch", "/api/tickets/" + created.body.id, { status: "in_progress" });
    expect(res.status).toBe(200);
    expect(db.prepare("SELECT status FROM tickets WHERE id = ?").get(created.body.id).status).toBe("in_progress");
  });

  test("a normal user cannot access staff statistics", async () => {
    const user = await registerAgent("Normal User", "user@example.com");
    const res = await user.get("/api/stats");
    expect(res.status).toBe(403);
  });

  test("an admin can promote another user to technician with a CSRF token", async () => {
    const admin = await registerAgent("Admin User", "admin@example.com", { admin: true });
    await registerAgent("Normal User", "user@example.com");
    const user = db.prepare("SELECT id FROM users WHERE email = ?").get("user@example.com");
    const res = await csrfRequest(admin, "patch", "/api/users/" + user.id + "/role", { role: "technician" });
    expect(res.status).toBe(200);
    expect(db.prepare("SELECT role FROM users WHERE id = ?").get(user.id).role).toBe("technician");
    expect(db.prepare("SELECT action FROM audit_events WHERE target_user_id = ?").get(user.id).action).toBe("user.role_changed");
  });

  test("a normal user cannot update a ticket", async () => {
    const user = await registerAgent("Normal User", "user@example.com");
    const created = await createTicket(user);
    const res = await csrfRequest(user, "patch", "/api/tickets/" + created.body.id, { status: "closed" });
    expect(res.status).toBe(403);
  });
});
