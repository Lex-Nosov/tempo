import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
async function fixture(fn, seed) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "tempo-test-"));
  let child, base;
  async function start() {
    child = spawn(process.execPath, ["server.mjs"], {
      cwd: import.meta.dirname,
      env: { ...process.env, PORT: "0", DATA_DIR: dir },
      stdio: ["ignore", "pipe", "pipe"],
    });
    base = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Server startup timeout")),
        5000,
      );
      child.once("error", (e) => {
        clearTimeout(timer);
        reject(e);
      });
      child.stdout.on("data", (b) => {
        const match = b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
        if (match) {
          clearTimeout(timer);
          resolve(match[0]);
        }
      });
      child.once("exit", (c) => {
        clearTimeout(timer);
        reject(Error("Server exit " + c));
      });
    });
  }
  async function stop() {
    if (!child) return;
    const done = once(child, "exit");
    child.kill("SIGTERM");
    await done;
    child = null;
  }
  async function request(p, method = "GET", body) {
    const r = await fetch(base + p, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return { status: r.status, data: await r.json() };
  }
  const withDB = (fn) => {
    const db = new DatabaseSync(path.join(dir, "tempo.sqlite"));
    try {
      return fn(db);
    } finally {
      db.close();
    }
  };
  try {
    if (seed) withDB(seed);
    await start();
    await fn({ request, start, stop, withDB });
  } finally {
    await stop();
    await rm(dir, { recursive: true, force: true });
  }
}
test("CRUD, validation, trash, restore, export and persistence", () =>
  fixture(async ({ request, start, stop }) => {
    assert.deepEqual((await request("/api/tasks")).data, []);
    const created = await request("/api/tasks", "POST", {
      title: "Тест задачи",
      project: "Работа",
      start: "2026-12-10T10:00",
      duration: 90,
      tags: ["код"],
      subtasks: [{ title: "Проверить", done: false }],
    });
    assert.equal(created.status, 200);
    const id = created.data.id;
    assert.equal(
      (
        await request("/api/tasks/" + id, "PATCH", {
          start: "2026-12-11T14:30",
          duration: 120,
        })
      ).data.start,
      "2026-12-11T14:30",
    );
    const completed = await request("/api/tasks/" + id, "PATCH", {
      done: true,
    });
    assert.ok(completed.data.completed_at);
    for (const data of [
      { duration: -1 },
      { start: "2026-02-30T10:00" },
      { repeat: "unknown" },
      { tags: [3] },
      { subtasks: [{ title: "x", done: "true" }] },
      { reminder: -5 },
    ])
      assert.equal(
        (await request("/api/tasks/" + id, "PATCH", data)).status,
        400,
      );
    assert.equal(
      (await request("/api/tasks", "POST", { title: "" })).status,
      400,
    );
    assert.equal((await request("/api/export")).data.version, 2);
    await stop();
    await start();
    const stored = (await request("/api/tasks")).data[0];
    assert.equal(stored.id, id);
    assert.equal(stored.done, 1);
    assert.equal(stored.start, "2026-12-11T14:30");
    assert.deepEqual(stored.tags, ["код"]);
    assert.equal(stored.duration, 120);
    assert.equal(
      (await request("/api/tasks/" + id, "PATCH", { done: false, start: null }))
        .data.completed_at,
      null,
    );
    assert.equal((await request("/api/tasks/" + id, "DELETE")).status, 200);
    assert.deepEqual((await request("/api/tasks")).data, []);
    assert.ok((await request("/api/state")).data.tasks[0].deleted_at);
    assert.equal(
      (await request("/api/tasks/" + id, "PATCH", { title: "x" })).status,
      404,
    );
    assert.equal(
      (await request("/api/tasks/" + id + "/restore", "POST", {})).status,
      200,
    );
    assert.equal((await request("/api/tasks")).data.length, 1);
    const second = (
      await request("/api/tasks", "POST", { title: "Вторая задача" })
    ).data;
    assert.equal(
      (await request("/api/tasks/reorder", "POST", { ids: [second.id, id] }))
        .status,
      200,
    );
    assert.deepEqual(
      (await request("/api/tasks")).data.map((t) => t.id),
      [second.id, id],
    );
    assert.equal(
      (await request("/api/tasks/reorder", "POST", { ids: [id, id] })).status,
      400,
    );
  }));
test("recurrence: month boundary, weekday skip and idempotent completion", () =>
  fixture(async ({ request }) => {
    const t = (
      await request("/api/tasks", "POST", {
        title: "Ежемесячная задача",
        start: "2026-01-31T10:00",
        repeat: "monthly",
        subtasks: [{ title: "Шаг", done: true }],
        tags: ["повтор"],
      })
    ).data;
    await request("/api/tasks/" + t.id, "PATCH", { done: true });
    let all = (await request("/api/tasks")).data;
    const next = all.find((x) => x.recurrence_parent === t.id);
    assert.equal(next.start, "2026-02-28T10:00");
    assert.equal(next.subtasks[0].done, false);
    assert.deepEqual(next.tags, ["повтор"]);
    await request("/api/tasks/" + t.id, "PATCH", { done: true });
    await request("/api/tasks/" + t.id, "PATCH", { done: false });
    await request("/api/tasks/" + t.id, "PATCH", { done: true });
    assert.equal((await request("/api/tasks")).data.length, 2);
    const weekday = (
      await request("/api/tasks", "POST", {
        title: "Будни",
        start: "2026-12-11T08:00",
        repeat: "weekdays",
      })
    ).data;
    await request("/api/tasks/" + weekday.id, "PATCH", { done: true });
    assert.equal(
      (await request("/api/tasks")).data.find(
        (x) => x.recurrence_parent === weekday.id,
      ).start,
      "2026-12-14T08:00",
    );
    const leap = (
      await request("/api/tasks", "POST", {
        title: "Ежегодно",
        start: "2024-02-29T08:00",
        repeat: "yearly",
      })
    ).data;
    await request("/api/tasks/" + leap.id, "PATCH", { done: true });
    assert.equal(
      (await request("/api/tasks")).data.find(
        (x) => x.recurrence_parent === leap.id,
      ).start,
      "2025-02-28T08:00",
    );
  }));
test("projects, habits, reminder acknowledgement, timer restart and one-time session logging", () =>
  fixture(async ({ request, start, stop, withDB }) => {
    assert.equal(
      (
        await request("/api/projects", "POST", {
          name: "Учёба",
          color: "#aabbcc",
        })
      ).status,
      200,
    );
    const t = (
      await request("/api/tasks", "POST", {
        title: "Прочитать",
        project: "Учёба",
        start: "2026-12-10T12:00",
        reminder: 15,
      })
    ).data;
    await request("/api/projects", "PATCH", { old: "Учёба", name: "Книги" });
    assert.equal((await request("/api/tasks")).data[0].project, "Книги");
    await request("/api/tasks/" + t.id + "/notify", "POST", {});
    assert.equal(
      (await request("/api/tasks")).data[0].notified_for,
      "2026-12-10T12:00|15",
    );
    await request("/api/tasks/" + t.id, "PATCH", { start: "2026-12-10T13:00" });
    assert.equal((await request("/api/tasks")).data[0].notified_for, null);
    const h = (await request("/api/habits", "POST", { title: "Читать" })).data;
    await request("/api/habits/" + h.id + "/check", "POST", {
      day: "2026-12-10",
      done: true,
    });
    await request("/api/habits/" + h.id + "/check", "POST", {
      day: "2026-12-10",
      done: true,
    });
    assert.equal((await request("/api/state")).data.habit_logs.length, 1);
    await request("/api/habits/" + h.id + "/check", "POST", {
      day: "2026-12-10",
      done: false,
    });
    assert.equal((await request("/api/state")).data.habit_logs.length, 0);
    assert.equal(
      (
        await request("/api/focus", "POST", {
          action: "start",
          minutes: 25,
          task_id: t.id,
          mode: "focus",
        })
      ).data.status,
      "running",
    );
    assert.equal(
      (
        await request("/api/focus", "POST", {
          action: "start",
          minutes: 25,
          mode: "focus",
        })
      ).status,
      400,
    );
    assert.equal(
      (await request("/api/focus", "POST", { action: "pause" })).data.status,
      "paused",
    );
    await stop();
    await start();
    assert.equal((await request("/api/state")).data.timer.status, "paused");
    assert.equal(
      (await request("/api/focus", "POST", { action: "resume" })).data.status,
      "running",
    );
    await stop();
    withDB((db) => {
      const timer = JSON.parse(
        db.prepare("SELECT value FROM settings WHERE key='timer'").get().value,
      );
      timer.ends_at = Date.now() - 1000;
      db.prepare("UPDATE settings SET value=? WHERE key='timer'").run(
        JSON.stringify(timer),
      );
    });
    await start();
    let s = (await request("/api/state")).data;
    assert.equal(s.timer.status, "finished");
    assert.equal(s.focus_logs.length, 1);
    assert.equal(s.focus_logs[0].seconds, 1500);
    assert.equal((await request("/api/state")).data.focus_logs.length, 1);
  }));
test("v1 database migration preserves existing user tasks", () =>
  fixture(
    async ({ request }) => {
      const t = (await request("/api/tasks")).data[0];
      assert.equal(t.title, "Старая задача");
      assert.equal(t.project, "Старый список");
      assert.equal(t.notes, "Не терять");
      assert.deepEqual(t.tags, []);
      assert.equal(t.repeat, "none");
      assert.equal(
        (await request("/api/state")).data.projects.some(
          (p) => p.name === "Старый список",
        ),
        true,
      );
    },
    (db) => {
      db.exec(
        "CREATE TABLE tasks(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',project TEXT NOT NULL DEFAULT 'Личное',priority TEXT NOT NULL DEFAULT 'normal',start TEXT,duration INTEGER NOT NULL DEFAULT 60,done INTEGER NOT NULL DEFAULT 0,completed_at TEXT,created_at TEXT NOT NULL)",
      );
      db.prepare(
        "INSERT INTO tasks(title,notes,project,created_at) VALUES(?,?,?,?)",
      ).run(
        "Старая задача",
        "Не терять",
        "Старый список",
        new Date().toISOString(),
      );
    },
  ));
