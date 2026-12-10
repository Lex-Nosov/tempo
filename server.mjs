import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = path.dirname(fileURLToPath(import.meta.url));
const data = process.env.DATA_DIR || path.join(root, "data");
mkdirSync(data, { recursive: true });
const db = new DatabaseSync(path.join(data, "tempo.sqlite"));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',project TEXT NOT NULL DEFAULT 'Личное',priority TEXT NOT NULL DEFAULT 'normal',start TEXT,duration INTEGER NOT NULL DEFAULT 60,done INTEGER NOT NULL DEFAULT 0,completed_at TEXT,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS projects(name TEXT PRIMARY KEY,color TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS habits(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,color TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS habit_logs(habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,day TEXT NOT NULL,PRIMARY KEY(habit_id,day));
CREATE TABLE IF NOT EXISTS focus_logs(id INTEGER PRIMARY KEY AUTOINCREMENT,task_id INTEGER,title TEXT NOT NULL,seconds INTEGER NOT NULL,completed_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);`);
const columns = new Set(
  db
    .prepare("PRAGMA table_info(tasks)")
    .all()
    .map((c) => c.name),
);
for (const [name, def] of Object.entries({
  tags: "TEXT NOT NULL DEFAULT '[]'",
  subtasks: "TEXT NOT NULL DEFAULT '[]'",
  repeat: "TEXT NOT NULL DEFAULT 'none'",
  all_day: "INTEGER NOT NULL DEFAULT 0",
  reminder: "INTEGER",
  notified_for: "TEXT",
  deleted_at: "TEXT",
  sort_order: "REAL NOT NULL DEFAULT 0",
  recurrence_parent: "INTEGER",
}))
  if (!columns.has(name))
    db.exec(`ALTER TABLE tasks ADD COLUMN ${name} ${def}`);
db.exec(
  "CREATE UNIQUE INDEX IF NOT EXISTS recurrence_unique ON tasks(recurrence_parent) WHERE recurrence_parent IS NOT NULL",
);
for (const name of [
  "Входящие",
  "Личное",
  ...db
    .prepare("SELECT DISTINCT project FROM tasks")
    .all()
    .map((t) => t.project),
])
  db.prepare("INSERT OR IGNORE INTO projects VALUES(?,?)").run(name, "#4779de");
const now = () => new Date().toISOString();
const unpack = (t) =>
  t
    ? { ...t, tags: JSON.parse(t.tags), subtasks: JSON.parse(t.subtasks) }
    : null;
const getTask = (id) =>
  unpack(db.prepare("SELECT * FROM tasks WHERE id=?").get(id));
const allTasks = () =>
  db
    .prepare("SELECT * FROM tasks ORDER BY sort_order,created_at DESC,id DESC")
    .all()
    .map(unpack);
const defaults = {
  title: "",
  notes: "",
  project: "Входящие",
  priority: "normal",
  start: null,
  duration: 60,
  done: 0,
  tags: [],
  subtasks: [],
  repeat: "none",
  all_day: 0,
  reminder: null,
  notified_for: null,
  sort_order: 0,
  deleted_at: null,
  recurrence_parent: null,
};
function fail(message, status = 400) {
  const e = Error(message);
  e.status = status;
  throw e;
}
function validDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s))
    return false;
  const d = new Date(s + "Z");
  return Number.isFinite(+d) && d.toISOString().slice(0, 16) === s;
}
function validate(body, old = defaults) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    fail("Некорректные данные");
  const t = { ...old, ...body };
  if (typeof t.title !== "string" || !t.title.trim() || t.title.length > 300)
    fail("Введите название до 300 символов");
  if (typeof t.notes !== "string" || t.notes.length > 10000)
    fail("Описание: не более 10 000 символов");
  if (
    typeof t.project !== "string" ||
    !t.project.trim() ||
    t.project.length > 80
  )
    fail("Укажите список");
  if (!["high", "medium", "low", "normal"].includes(t.priority))
    fail("Неверный приоритет");
  if (t.start !== null && !validDate(t.start)) fail("Неверная дата");
  if (!Number.isInteger(t.duration) || t.duration < 15 || t.duration > 1440)
    fail("Длительность: от 15 до 1440 минут");
  if (
    ![true, false, 0, 1].includes(t.done) ||
    ![true, false, 0, 1].includes(t.all_day)
  )
    fail("Неверный статус");
  if (
    !["none", "daily", "weekdays", "weekly", "monthly", "yearly"].includes(
      t.repeat,
    )
  )
    fail("Неверный повтор");
  if (t.repeat !== "none" && !t.start) fail("Для повтора задайте дату");
  if (
    t.reminder !== null &&
    (!Number.isInteger(t.reminder) || t.reminder < 0 || t.reminder > 10080)
  )
    fail("Неверное напоминание");
  if (
    !Array.isArray(t.tags) ||
    t.tags.length > 20 ||
    t.tags.some((v) => typeof v !== "string" || !v.trim() || v.length > 40)
  )
    fail("До 20 тегов, каждый до 40 символов");
  if (
    !Array.isArray(t.subtasks) ||
    t.subtasks.length > 100 ||
    t.subtasks.some(
      (s) =>
        !s ||
        typeof s.title !== "string" ||
        !s.title.trim() ||
        s.title.length > 300 ||
        typeof s.done !== "boolean",
    )
  )
    fail("Проверьте подзадачи");
  if (typeof t.sort_order !== "number" || !Number.isFinite(t.sort_order))
    fail("Неверный порядок");
  return {
    ...t,
    title: t.title.trim(),
    project: t.project.trim(),
    tags: [...new Set(t.tags.map((s) => s.trim()))],
    subtasks: t.subtasks.map((s) => ({ title: s.title.trim(), done: s.done })),
    done: Number(Boolean(t.done)),
    all_day: Number(Boolean(t.all_day)),
    completed_at: t.done ? old.completed_at || now() : null,
    deleted_at: old.deleted_at,
    recurrence_parent: old.recurrence_parent,
    notified_for:
      t.start !== old.start || t.reminder !== old.reminder
        ? null
        : old.notified_for,
  };
}
const taskFields = [
  "title",
  "notes",
  "project",
  "priority",
  "start",
  "duration",
  "done",
  "completed_at",
  "tags",
  "subtasks",
  "repeat",
  "all_day",
  "reminder",
  "notified_for",
  "sort_order",
  "deleted_at",
  "recurrence_parent",
];
function saveTask(t, id) {
  db.prepare("INSERT OR IGNORE INTO projects VALUES(?,?)").run(
    t.project,
    "#4779de",
  );
  const vals = taskFields.map((k) =>
    ["tags", "subtasks"].includes(k) ? JSON.stringify(t[k]) : (t[k] ?? null),
  );
  if (id)
    db.prepare(
      `UPDATE tasks SET ${taskFields.map((k) => `"${k}"=?`).join(",")} WHERE id=?`,
    ).run(...vals, id);
  else
    id = Number(
      db
        .prepare(
          `INSERT INTO tasks(${taskFields.map((k) => `"${k}"`).join(",")},created_at) VALUES(${taskFields.map(() => "?").join(",")},?)`,
        )
        .run(...vals, now()).lastInsertRowid,
    );
  return getTask(id);
}
export function nextDate(start, repeat) {
  const d = new Date(start + "Z"),
    day = d.getUTCDate();
  if (repeat === "daily" || repeat === "weekdays") {
    d.setUTCDate(day + 1);
    if (repeat === "weekdays")
      while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  }
  if (repeat === "weekly") d.setUTCDate(day + 7);
  if (repeat === "monthly" || repeat === "yearly") {
    d.setUTCDate(1);
    if (repeat === "monthly") d.setUTCMonth(d.getUTCMonth() + 1);
    else d.setUTCFullYear(d.getUTCFullYear() + 1);
    const last = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
    ).getUTCDate();
    d.setUTCDate(Math.min(day, last));
  }
  return d.toISOString().slice(0, 16);
}
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
function timer() {
  const row = db.prepare("SELECT value FROM settings WHERE key='timer'").get();
  return row ? JSON.parse(row.value) : { status: "idle" };
}
function setTimer(t) {
  db.prepare(
    "INSERT INTO settings VALUES('timer',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
  ).run(JSON.stringify(t));
  return t;
}
function syncTimer() {
  let t = timer();
  if (t.status === "running" && t.ends_at <= Date.now()) {
    transaction(() => {
      if (t.mode === "focus")
        db.prepare(
          "INSERT INTO focus_logs(task_id,title,seconds,completed_at) VALUES(?,?,?,?)",
        ).run(t.task_id, t.title, t.total_seconds, now());
      t = setTimer({ ...t, status: "finished", remaining: 0 });
    });
  }
  return t;
}
const server = http.createServer(async (req, res) => {
  const send = (status, value) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(value));
  };
  try {
    const url = new URL(req.url, "http://localhost"),
      p = url.pathname,
      method = req.method;
    if (p.startsWith("/api/")) {
      if (
        req.headers.origin &&
        req.headers.origin !== "http://" + req.headers.host
      )
        return send(403, { error: "Недопустимый источник" });
      let body = {};
      if (["POST", "PATCH", "PUT"].includes(method)) {
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 150000) fail("Слишком много данных", 413);
        }
        try {
          body = JSON.parse(raw);
        } catch {
          fail("Некорректный JSON");
        }
      }
      if (method === "GET" && p === "/api/state") {
        const currentTimer = syncTimer();
        return send(200, {
          tasks: allTasks(),
          projects: db.prepare("SELECT * FROM projects ORDER BY rowid").all(),
          habits: db.prepare("SELECT * FROM habits").all(),
          habit_logs: db.prepare("SELECT * FROM habit_logs").all(),
          focus_logs: db
            .prepare("SELECT * FROM focus_logs ORDER BY id DESC")
            .all(),
          timer: currentTimer,
        });
      }
      if (method === "GET" && p === "/api/tasks")
        return send(
          200,
          allTasks().filter((t) => !t.deleted_at),
        );
      if (method === "GET" && p === "/api/export") {
        res.setHeader(
          "Content-Disposition",
          'attachment; filename="tempo-backup.json"',
        );
        return send(200, {
          version: 2,
          tasks: allTasks(),
          projects: db.prepare("SELECT * FROM projects").all(),
          habits: db.prepare("SELECT * FROM habits").all(),
          habit_logs: db.prepare("SELECT * FROM habit_logs").all(),
          focus_logs: db.prepare("SELECT * FROM focus_logs").all(),
        });
      }
      const match = p.match(/^\/api\/tasks\/(\d+)(?:\/(restore|notify))?$/);
      if (match) {
        const id = Number(match[1]),
          old = getTask(id);
        if (!old) fail("Задача не найдена", 404);
        if (method === "POST" && match[2] === "restore") {
          db.prepare("UPDATE tasks SET deleted_at=NULL WHERE id=?").run(id);
          return send(200, getTask(id));
        }
        if (old.deleted_at) fail("Задача в корзине", 404);
        if (method === "POST" && match[2] === "notify") {
          db.prepare("UPDATE tasks SET notified_for=? WHERE id=?").run(
            old.start + "|" + old.reminder,
            id,
          );
          return send(200, { ok: true });
        }
        if (method === "DELETE" && !match[2]) {
          db.prepare("UPDATE tasks SET deleted_at=? WHERE id=?").run(now(), id);
          return send(200, { ok: true });
        }
        if (method === "PATCH" && !match[2]) {
          const t = validate(body, old);
          const result = transaction(() => {
            const saved = saveTask(t, id);
            if (
              !old.done &&
              t.done &&
              t.repeat !== "none" &&
              !db
                .prepare("SELECT id FROM tasks WHERE recurrence_parent=?")
                .get(id)
            ) {
              saveTask(
                {
                  ...t,
                  start: nextDate(t.start, t.repeat),
                  done: 0,
                  completed_at: null,
                  notified_for: null,
                  subtasks: t.subtasks.map((s) => ({ ...s, done: false })),
                  recurrence_parent: id,
                },
                null,
              );
            }
            return saved;
          });
          return send(200, result);
        }
      }
      if (method === "POST" && p === "/api/tasks/reorder") {
        const ids = body.ids;
        if (
          !Array.isArray(ids) ||
          ids.length > 5000 ||
          ids.some(
            (id) =>
              !Number.isInteger(id) || !getTask(id) || getTask(id).deleted_at,
          ) ||
          new Set(ids).size !== ids.length
        )
          fail("Неверный порядок задач");
        transaction(() => {
          const stmt = db.prepare("UPDATE tasks SET sort_order=? WHERE id=?");
          ids.forEach((id, i) => stmt.run(i, id));
        });
        return send(200, { ok: true });
      }
      if (method === "POST" && p === "/api/tasks")
        return send(200, saveTask(validate(body), null));
      if (method === "POST" && p === "/api/projects") {
        const name = body.name?.trim();
        if (!name || name.length > 80)
          fail("Название списка: от 1 до 80 символов");
        const color = body.color || "#4779de";
        if (!/^#[0-9a-f]{6}$/i.test(color)) fail("Неверный цвет");
        if (db.prepare("SELECT name FROM projects WHERE name=?").get(name))
          fail("Такой список уже есть");
        db.prepare("INSERT INTO projects VALUES(?,?)").run(name, color);
        return send(200, { name, color });
      }
      if (method === "PATCH" && p === "/api/projects") {
        const old = body.old,
          name = body.name?.trim();
        if (old === "Входящие") fail("Входящие нельзя переименовать");
        if (!name || name.length > 80) fail("Укажите название списка");
        if (!db.prepare("SELECT name FROM projects WHERE name=?").get(old))
          fail("Список не найден", 404);
        if (
          name !== old &&
          db.prepare("SELECT name FROM projects WHERE name=?").get(name)
        )
          fail("Такой список уже есть");
        transaction(() => {
          db.prepare("UPDATE projects SET name=? WHERE name=?").run(name, old);
          db.prepare("UPDATE tasks SET project=? WHERE project=?").run(
            name,
            old,
          );
        });
        return send(200, { ok: true });
      }
      if (method === "POST" && p === "/api/habits") {
        if (
          typeof body.title !== "string" ||
          !body.title.trim() ||
          body.title.length > 100
        )
          fail("Название привычки: от 1 до 100 символов");
        const color = body.color || "#4e9a83";
        if (!/^#[0-9a-f]{6}$/i.test(color)) fail("Неверный цвет");
        const r = db
          .prepare("INSERT INTO habits(title,color,created_at) VALUES(?,?,?)")
          .run(body.title.trim(), color, now());
        return send(200, { id: Number(r.lastInsertRowid) });
      }
      const habit = p.match(/^\/api\/habits\/(\d+)\/check$/);
      if (habit && method === "POST") {
        const id = Number(habit[1]);
        if (!db.prepare("SELECT id FROM habits WHERE id=?").get(id))
          fail("Привычка не найдена", 404);
        if (!validDate(body.day + "T00:00") || typeof body.done !== "boolean")
          fail("Неверная отметка");
        if (body.done)
          db.prepare("INSERT OR IGNORE INTO habit_logs VALUES(?,?)").run(
            id,
            body.day,
          );
        else
          db.prepare("DELETE FROM habit_logs WHERE habit_id=? AND day=?").run(
            id,
            body.day,
          );
        return send(200, { ok: true });
      }
      if (method === "POST" && p === "/api/focus") {
        let t = syncTimer();
        const action = body.action;
        if (action === "start") {
          if (["running", "paused"].includes(t.status))
            fail("Сначала завершите текущий таймер");
          const minutes = body.minutes;
          if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120)
            fail("От 1 до 120 минут");
          const task = body.task_id ? getTask(Number(body.task_id)) : null;
          if (body.task_id && (!task || task.deleted_at))
            fail("Задача не найдена");
          if (!["focus", "break"].includes(body.mode)) fail("Неверный режим");
          t = {
            status: "running",
            mode: body.mode,
            total_seconds: minutes * 60,
            remaining: minutes * 60,
            ends_at: Date.now() + minutes * 60000,
            task_id: task?.id || null,
            title: task?.title || "Свободный фокус",
          };
        } else if (action === "pause" && t.status === "running")
          t = {
            ...t,
            status: "paused",
            remaining: Math.max(0, Math.ceil((t.ends_at - Date.now()) / 1000)),
          };
        else if (action === "resume" && t.status === "paused")
          t = {
            ...t,
            status: "running",
            ends_at: Date.now() + t.remaining * 1000,
          };
        else if (action === "cancel") t = { status: "idle" };
        else fail("Действие недоступно");
        return send(200, setTimer(t));
      }
      return send(404, { error: "Не найдено" });
    }
    const files = {
      "/": "index.html",
      "/app.js": "app.js",
      "/style.css": "style.css",
    };
    if (!files[p]) return send(404, { error: "Не найдено" });
    res.writeHead(200, {
      "Content-Type": {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
      }[path.extname(files[p])],
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(readFileSync(path.join(root, "public", files[p])));
  } catch (e) {
    if (!e.status) console.error(e);
    send(e.status || 500, { error: e.status ? e.message : "Ошибка сервера" });
  }
});
server.listen(Number(process.env.PORT || 4317), "127.0.0.1", () =>
  console.log(`Tempo: http://127.0.0.1:${server.address().port}`),
);
for (const sig of ["SIGINT", "SIGTERM"])
  process.on(sig, () =>
    server.close(() => {
      db.close();
      process.exit(0);
    }),
  );
