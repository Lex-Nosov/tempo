const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const paths = {
  check: "m5 12 4 4L19 6",
  calendar: "M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2",
  tasks: "m3 6 2 2 4-4m3 2h9M3 13l2 2 4-4m3 2h9M3 20l2 2 4-4m3 2h9",
  today: "M3 7h18v14H3zM7 3v5m10-5v5M8 12h3v3H8",
  week: "M3 7h18v14H3zM7 3v5m10-5v5M7 12h10M7 16h6",
  inbox: "M4 4h16l2 15H2L4 4Zm-1 9h5l2 3h4l2-3h5",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  focus: "M9 2h6m-3 4v3m6-3 2 2M12 9v5l3 2M21 14a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  habit: "m4 12 5 5L20 5M20 12v8H3V3h12",
  chart: "M4 20V10m8 10V3m8 17v-7M2 22h20",
  search: "m16 16 5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  plus: "M12 5v14M5 12h14",
  chevron: "m9 5 7 7-7 7",
  close: "m6 6 12 12M6 18 18 6",
  menu: "M3 6h18M3 12h18M3 18h18",
  flag: "M5 22V3c5-4 9 4 14 0v11c-5 4-9-4-14 0",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  tag: "M2 3h9l11 11-9 9L2 12V3Zm5 4h.01",
  list: "M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01",
  repeat:
    "m17 2 4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4m14-1v3a2 2 0 0 1-2 2H3",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0",
  moon: "M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10",
  restore: "M3 10a9 9 0 1 1 1 8M3 3v7h7",
  grip: "M8 5h.01M16 5h.01M8 12h.01M16 12h.01M8 19h.01M16 19h.01",
  play: "m7 3 14 9-14 9V3",
  pause: "M8 4v16M16 4v16",
  bell: "M5 16V9a7 7 0 0 1 14 0v7l2 3H3l2-3Zm4 6h6",
  download: "M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5",
};
const icon = (name, size = 20) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.list}"/></svg>`;
const dateKey = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
  today = () => dateKey(new Date());
const addDays = (d, n) => {
    const r = new Date(d);
    r.setDate(r.getDate() + n);
    return r;
  },
  monday = (d) => addDays(d, -((d.getDay() + 6) % 7)),
  pad = (n) => String(n).padStart(2, "0");
const dateTitle = (s) => {
  if (!s) return "";
  const k = s.slice(0, 10);
  return k === today()
    ? "Сегодня"
    : k === dateKey(addDays(new Date(), 1))
      ? "Завтра"
      : new Date(s).toLocaleDateString("ru", {
          day: "numeric",
          month: "short",
        });
};
const repeatNames = {
  none: "Не повторять",
  daily: "Каждый день",
  weekdays: "По будням",
  weekly: "Каждую неделю",
  monthly: "Каждый месяц",
  yearly: "Каждый год",
};
const priorityNames = {
    high: "Высокий",
    medium: "Средний",
    low: "Низкий",
    normal: "Без приоритета",
  },
  priorityOrder = { high: 0, medium: 1, low: 2, normal: 3 };
let state = {
    tasks: [],
    projects: [],
    habits: [],
    habit_logs: [],
    focus_logs: [],
    timer: { status: "idle" },
  },
  view = localStorage.getItem("tempo-view") || "calendar",
  list = "all",
  tag = "",
  query = "",
  cursor = new Date(),
  calendarMode = localStorage.getItem("tempo-calendar") || "week",
  sort = "date",
  showCompleted = localStorage.getItem("tempo-completed") !== "false",
  selected = null,
  dirty = false,
  draftSubtasks = [],
  calendarScroll = 480,
  dialogAction = null,
  toastAction = null;
const activeTasks = () => state.tasks.filter((t) => !t.deleted_at),
  pending = () => activeTasks().filter((t) => !t.done),
  projectColor = (name) =>
    state.projects.find((p) => p.name === name)?.color || "#4779de";
if (!["calendar", "tasks", "matrix", "focus", "habits", "stats"].includes(view))
  view = "calendar";
document.documentElement.dataset.theme =
  localStorage.getItem("tempo-theme") || "light";
async function api(url, method = "GET", body) {
  const r = await fetch("/api" + url, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Ошибка запроса");
  return data;
}
function toast(message, action = null, label = "Отменить") {
  toastAction = action;
  $("#toast").innerHTML =
    `<span>${esc(message)}</span>${action ? `<button id="toast-action">${esc(label)}</button>` : ""}`;
  $("#toast").classList.add("show");
  if (action)
    $("#toast-action").onclick = async () => {
      try {
        await action();
        $("#toast").classList.remove("show");
      } catch (e) {
        toast(e.message);
      }
    };
  clearTimeout(toast.timer);
  toast.timer = setTimeout(
    () => $("#toast").classList.remove("show"),
    action ? 9000 : 4000,
  );
}
async function refresh() {
  state = await api("/state");
  render();
}
async function patchTask(id, data) {
  await api("/tasks/" + id, "PATCH", data);
  await refresh();
}
function keepScroll() {
  if ($(".time-scroll")) calendarScroll = $(".time-scroll").scrollTop;
}
function filtered(includeDone = true) {
  return activeTasks().filter(
    (t) =>
      (includeDone || !t.done) &&
      (!tag || t.tags.includes(tag)) &&
      (!query ||
        [
          t.title,
          t.notes,
          t.project,
          ...t.tags,
          ...t.subtasks.map((s) => s.title),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query)),
  );
}
function canClose() {
  return (
    !dirty || confirm("Есть несохранённые изменения. Закрыть без сохранения?")
  );
}
function closeDetails() {
  if (!canClose()) return false;
  selected = null;
  dirty = false;
  $("#details").hidden = true;
  document.body.classList.remove("details-open");
  return true;
}
function navigate(next, nextList = "all") {
  if (!closeDetails()) return;
  keepScroll();
  view = next;
  list = nextList;
  tag = "";
  query = "";
  localStorage.setItem("tempo-view", view);
  document.body.classList.remove("sidebar-open");
  render();
}
function button(name, label, attrs = "", cls = "icon-button") {
  return `<button class="${cls}" ${attrs} aria-label="${esc(label)}" title="${esc(label)}">${icon(name)}</button>`;
}
function render() {
  keepScroll();
  renderRail();
  renderSidebar();
  renderHeader();
  if (view === "calendar") renderCalendar();
  if (view === "tasks") renderTasks();
  if (view === "matrix") renderMatrix();
  if (view === "focus") renderFocus();
  if (view === "habits") renderHabits();
  if (view === "stats") renderStats();
  bindCommon();
}
function renderRail() {
  const items = [
    ["tasks", "tasks", "Задачи"],
    ["calendar", "calendar", "Календарь"],
    ["matrix", "grid", "Матрица"],
    ["focus", "focus", "Фокус"],
    ["habits", "habit", "Привычки"],
    ["stats", "chart", "Статистика"],
  ];
  $("#rail").innerHTML =
    `<a href="/" class="logo" title="Tempo">${icon("check", 27)}</a><div class="rail-items">${items.map(([v, i, l]) => button(i, l, `data-view="${v}"`, "rail-button " + (view === v ? "active" : ""))).join("")}</div><div class="rail-bottom">${button("moon", "Сменить тему", 'id="theme"')}<span class="profile" title="Локальное пространство">Л</span></div>`;
  $("#theme").onclick = () => {
    document.documentElement.dataset.theme =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem("tempo-theme", document.documentElement.dataset.theme);
  };
  $$("[data-view]").forEach(
    (b) => (b.onclick = () => navigate(b.dataset.view)),
  );
}
function renderSidebar() {
  const counts = {
    all: pending().length,
    inbox: pending().filter((t) => t.project === "Входящие").length,
    today: pending().filter((t) => t.start?.slice(0, 10) === today()).length,
    week: pending().filter(
      (t) =>
        t.start &&
        t.start.slice(0, 10) >= today() &&
        t.start.slice(0, 10) <= dateKey(addDays(new Date(), 6)),
    ).length,
    completed: activeTasks().filter((t) => t.done).length,
    trash: state.tasks.filter((t) => t.deleted_at).length,
  };
  const nav = [
    ["inbox", "inbox", "Входящие"],
    ["today", "today", "Сегодня"],
    ["week", "week", "Следующие 7 дней"],
    ["all", "list", "Все задачи"],
  ];
  $("#sidebar").innerHTML =
    `<div class="workspace-name">Tempo <span>Личное пространство</span></div><button class="sidebar-search" id="search-open">${icon("search", 17)} Поиск <kbd>⌘ K</kbd></button><nav>${nav.map(([k, i, l]) => `<button data-list="${k}" class="nav-item ${view === "tasks" && list === k && !tag ? "selected" : ""}">${icon(i, 19)}<span>${l}</span><small>${counts[k] || ""}</small></button>`).join("")}</nav><div class="sidebar-section">Списки ${button("plus", "Создать список", 'id="new-project"')}</div><nav>${state.projects
      .filter((p) => p.name !== "Входящие")
      .map(
        (p) =>
          `<button class="nav-item ${view === "tasks" && list === "project:" + p.name ? "selected" : ""}" data-project="${esc(p.name)}"><span class="list-icon" style="color:${p.color}">${icon("list", 18)}</span><span>${esc(p.name)}</span><small>${pending().filter((t) => t.project === p.name).length || ""}</small></button>`,
      )
      .join(
        "",
      )}</nav><div class="sidebar-section">Теги</div><div class="tags-nav">${
      [...new Set(activeTasks().flatMap((t) => t.tags))]
        .sort()
        .map(
          (t) =>
            `<button data-tag="${esc(t)}" class="${tag === t ? "selected" : ""}"><span>#</span>${esc(t)}</button>`,
        )
        .join("") ||
      '<span class="sidebar-hint">Добавляйте теги в задачах</span>'
    }</div><div class="sidebar-bottom"><button class="nav-item ${list === "completed" && view === "tasks" ? "selected" : ""}" data-list="completed">${icon("check", 19)}<span>Завершённые</span><small>${counts.completed || ""}</small></button><button class="nav-item ${list === "trash" && view === "tasks" ? "selected" : ""}" data-list="trash">${icon("trash", 19)}<span>Корзина</span><small>${counts.trash || ""}</small></button><div class="local-status"><i></i> На этом устройстве · SQLite</div></div>`;
  $$("[data-list]").forEach(
    (b) => (b.onclick = () => navigate("tasks", b.dataset.list)),
  );
  $$("[data-project]").forEach(
    (b) =>
      (b.onclick = () => navigate("tasks", "project:" + b.dataset.project)),
  );
  $$("[data-tag]").forEach(
    (b) =>
      (b.onclick = () => {
        if (!closeDetails()) return;
        view = "tasks";
        list = "all";
        tag = b.dataset.tag;
        render();
      }),
  );
  $("#new-project").onclick = () =>
    smallDialog(
      "Новый список",
      "Название списка",
      async (name, color) => {
        await api("/projects", "POST", { name, color });
        await refresh();
        navigate("tasks", "project:" + name);
      },
      true,
    );
  $("#search-open").onclick = () => {
    document.body.classList.add("search-open");
    document.body.classList.remove("sidebar-open");
    $("#search").focus();
  };
}
function currentTitle() {
  if (query) return "Результаты поиска";
  if (view === "tasks") {
    if (tag) return "#" + tag;
    if (list.startsWith("project:")) return list.slice(8);
    return {
      all: "Все задачи",
      inbox: "Входящие",
      today: "Сегодня",
      week: "Следующие 7 дней",
      completed: "Завершённые",
      trash: "Корзина",
    }[list];
  }
  return {
    calendar: "Календарь",
    matrix: "Матрица приоритетов",
    focus: "Фокус",
    habits: "Привычки",
    stats: "Статистика",
  }[view];
}
function renderHeader() {
  $("#header").innerHTML =
    `<div class="header-left">${button("menu", "Открыть меню", 'id="mobile-menu"')}<h1>${esc(currentTitle())}</h1>${view === "tasks" && list.startsWith("project:") ? `<button class="text-button" id="rename-project" title="Переименовать список">Изменить</button>` : ""}</div><div class="header-right"><label class="search">${icon("search", 17)}<input id="search" aria-label="Поиск задач" placeholder="Поиск" value="${esc(query)}"></label>${button("plus", "Новая задача", 'id="add-task"', "primary add-task")}${button(showCompleted ? "check" : "list", showCompleted ? "Скрыть выполненные" : "Показать выполненные", 'id="toggle-done"')}</div>`;
  $("#mobile-menu").onclick = () =>
    document.body.classList.toggle("sidebar-open");
  $("#add-task").onclick = () => openTask();
  $("#toggle-done").onclick = () => {
    showCompleted = !showCompleted;
    localStorage.setItem("tempo-completed", String(showCompleted));
    render();
  };
  $("#search").oninput = (e) => {
    query = e.target.value.toLowerCase();
    const pos = e.target.selectionStart;
    render();
    $("#search").focus();
    $("#search").setSelectionRange(pos, pos);
  };
  if ($("#rename-project"))
    $("#rename-project").onclick = () => {
      const old = list.slice(8);
      smallDialog(
        "Переименовать список",
        "Название списка",
        async (name) => {
          await api("/projects", "PATCH", { old, name });
          list = "project:" + name;
          await refresh();
        },
        false,
        old,
      );
    };
}
function smallDialog(title, label, action, color = false, value = "") {
  $("#dialog-title").textContent = title;
  $("#dialog-label").firstChild.textContent = label;
  $("#dialog-input").value = value;
  $("#dialog-color-label").hidden = !color;
  $("#small-form button[type=submit]").textContent = value
    ? "Сохранить"
    : "Создать";
  dialogAction = action;
  $("#small-dialog").showModal();
  $("#dialog-input").focus();
}
$("#dialog-close").onclick = () => $("#small-dialog").close();
$("#small-form").onsubmit = async (e) => {
  e.preventDefault();
  const b = e.submitter;
  b.disabled = true;
  try {
    await dialogAction(
      $("#dialog-input").value.trim(),
      $("#dialog-color").value,
    );
    $("#small-dialog").close();
  } catch (e) {
    toast(e.message);
  } finally {
    b.disabled = false;
  }
};
$("#sidebar-shade").onclick = () =>
  document.body.classList.remove("sidebar-open");
function taskCard(t, compact = false) {
  const subs = t.subtasks.length,
    doneSubs = t.subtasks.filter((s) => s.done).length;
  return `<div class="task-row ${compact ? "compact" : ""} ${t.done ? "done" : ""} ${selected === t.id ? "selected" : ""}" data-task="${t.id}" style="--task-color:${projectColor(t.project)}"><button class="complete priority-${t.priority} ${t.done ? "checked" : ""}" data-complete="${t.id}" aria-label="${t.done ? "Вернуть в работу" : "Завершить"}: ${esc(t.title)}" aria-pressed="${!!t.done}" title="${t.done ? "Вернуть в работу" : "Завершить задачу"}">${icon("check", 13)}</button><button class="task-content" data-open="${t.id}"><span class="task-name">${esc(t.title)}</span><span class="task-meta">${t.start ? `<span class="${!t.done && t.start.slice(0, 10) < today() ? "overdue" : ""}">${compact ? (t.all_day ? "Весь день" : t.start.slice(11)) : dateTitle(t.start) + (t.all_day ? "" : " " + t.start.slice(11))}</span>` : ""}${t.repeat !== "none" ? icon("repeat", 12) : ""}${subs ? `<span>${doneSubs}/${subs}</span>` : ""}${!compact ? t.tags.map((tag) => `<span class="task-tag">#${esc(tag)}</span>`).join("") : ""}${!compact ? `<span class="task-project">${esc(t.project)}</span>` : ""}</span></button>${!compact && t.priority !== "normal" ? `<span class="priority-marker priority-${t.priority}">${icon("flag", 15)}</span>` : ""}<span class="drag-handle" title="Перетащить">${icon("grip", 14)}</span></div>`;
}
function empty(
  title = "Пока нет задач",
  text = "Добавьте задачу и освободите место для новых идей.",
) {
  return `<div class="empty"><div class="empty-icon">${icon("tasks", 36)}</div><h2>${title}</h2><p>${text}</p><button class="primary" data-new>Добавить задачу</button></div>`;
}
function sortTasks(items) {
  return [...items].sort((a, b) =>
    sort === "priority"
      ? priorityOrder[a.priority] - priorityOrder[b.priority] ||
        a.sort_order - b.sort_order
      : sort === "title"
        ? a.title.localeCompare(b.title, "ru")
        : sort === "manual"
          ? a.sort_order - b.sort_order || b.id - a.id
          : (a.start || "9999").localeCompare(b.start || "9999") ||
            priorityOrder[a.priority] - priorityOrder[b.priority],
  );
}
function listTasks() {
  let items =
    list === "trash" ? state.tasks.filter((t) => t.deleted_at) : filtered();
  if (list === "inbox") items = items.filter((t) => t.project === "Входящие");
  if (list === "today")
    items = items.filter((t) => t.start?.slice(0, 10) <= today());
  if (list === "week")
    items = items.filter(
      (t) =>
        t.start &&
        t.start.slice(0, 10) >= today() &&
        t.start.slice(0, 10) <= dateKey(addDays(new Date(), 6)),
    );
  if (list.startsWith("project:"))
    items = items.filter((t) => t.project === list.slice(8));
  if (list === "completed") items = items.filter((t) => t.done);
  return items;
}
function renderTasks() {
  const items = listTasks(),
    isArchive = ["completed", "trash"].includes(list),
    work = sortTasks(items.filter((t) => !t.done)),
    done = items
      .filter((t) => t.done)
      .sort((a, b) =>
        (b.completed_at || "").localeCompare(a.completed_at || ""),
      );
  const subtitle =
    list === "today"
      ? new Date().toLocaleDateString("ru", {
          weekday: "long",
          day: "numeric",
          month: "long",
        })
      : list === "trash"
        ? "Удалённые задачи можно восстановить."
        : `${work.length} в работе · ${done.length} выполнено`;
  $("#content").innerHTML =
    `<div class="list-page"><div class="list-topline"><span>${subtitle}</span><label class="sort-label">${icon("list", 15)}<select id="sort" aria-label="Сортировка">${[
      ["date", "По дате"],
      ["priority", "По приоритету"],
      ["title", "По названию"],
      ["manual", "Мой порядок"],
    ]
      .map(
        ([v, l]) =>
          `<option value="${v}" ${sort === v ? "selected" : ""}>${l}</option>`,
      )
      .join(
        "",
      )}</select></label></div>${!isArchive ? `<form id="quick-add" class="quick-add">${icon("plus", 19)}<input id="quick-title" required maxlength="300" placeholder="Добавить задачу, нажмите Enter" aria-label="Быстро добавить задачу"><button type="submit">Добавить</button></form>` : ""}<div class="task-groups">${list === "trash" ? items.map((t) => `<div class="trash-row"><div><strong>${esc(t.title)}</strong><small>${esc(t.project)} · ${dateTitle(t.deleted_at)}</small></div><button data-restore="${t.id}" class="text-button">${icon("restore", 16)} Восстановить</button></div>`).join("") || empty("Корзина пуста", "Удалённые задачи появятся здесь.") : list === "completed" ? done.map((t) => taskCard(t)).join("") || empty("Первые победы впереди", "Выполненные задачи появятся здесь.") : renderTaskGroups(work) + (showCompleted && done.length ? `<details class="completed-section"><summary>Завершено <span>${done.length}</span></summary>${done.map((t) => taskCard(t)).join("")}</details>` : "")}</div><p class="list-footnote">N — новая задача · ⌘/Ctrl K — поиск${sort === "manual" ? " · Перетаскивайте строки, чтобы менять порядок" : ""}</p></div>`;
  $("#sort").onchange = (e) => {
    sort = e.target.value;
    render();
  };
  if ($("#quick-add"))
    $("#quick-add").onsubmit = async (e) => {
      e.preventDefault();
      const input = $("#quick-title");
      try {
        await api("/tasks", "POST", {
          title: input.value,
          project: list.startsWith("project:") ? list.slice(8) : "Входящие",
          start:
            list === "today" || list === "week" ? today() + "T09:00" : null,
          all_day: list === "today" || list === "week" ? 1 : 0,
          tags: tag ? [tag] : [],
        });
        await refresh();
        $("#quick-title")?.focus();
      } catch (e) {
        toast(e.message);
      }
    };
  $$("[data-restore]").forEach(
    (b) =>
      (b.onclick = async () => {
        try {
          await api("/tasks/" + b.dataset.restore + "/restore", "POST", {});
          await refresh();
          toast("Задача восстановлена");
        } catch (e) {
          toast(e.message);
        }
      }),
  );
}
function renderTaskGroups(items) {
  if (!items.length)
    return empty(
      list === "today" ? "На сегодня всё" : "Здесь пока спокойно",
      list === "today"
        ? "Можно выдохнуть или запланировать что-то ещё."
        : "Добавьте первую задачу в этот список.",
    );
  const groups = new Map();
  for (const t of items) {
    const key =
      sort === "priority"
        ? priorityNames[t.priority]
        : sort === "date"
          ? t.start
            ? t.start.slice(0, 10) < today()
              ? "Просрочено"
              : dateTitle(t.start)
            : "Без даты"
          : "Задачи";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  return [...groups]
    .map(
      ([name, ts]) =>
        `<section class="task-group"><h2 class="group-title ${name === "Просрочено" ? "overdue" : ""}">${esc(name)} <span>${ts.length}</span></h2>${ts.map((t) => taskCard(t)).join("")}</section>`,
    )
    .join("");
}
function calendarTasks() {
  return filtered(showCompleted).filter((t) => t.start);
}
function renderCalendar() {
  const start = calendarMode === "week" ? monday(cursor) : new Date(cursor),
    days = calendarMode === "day" ? 1 : 7,
    dateLabel =
      calendarMode === "month"
        ? cursor.toLocaleDateString("ru", { month: "long", year: "numeric" })
        : calendarMode === "day"
          ? cursor.toLocaleDateString("ru", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })
          : `${start.getDate()} – ${addDays(start, 6).toLocaleDateString("ru", { day: "numeric", month: "long", year: "numeric" })}`;
  $("#content").innerHTML =
    `<div class="calendar-layout"><section class="calendar-panel"><div class="calendar-toolbar"><div class="date-nav"><button id="cal-today">Сегодня</button>${button("chevron", "Предыдущий период", 'id="cal-prev"', "icon-button backwards")}${button("chevron", "Следующий период", 'id="cal-next"')}<h2>${dateLabel}</h2></div><div class="segmented">${[
      ["day", "День"],
      ["week", "Неделя"],
      ["month", "Месяц"],
    ]
      .map(
        ([v, l]) =>
          `<button data-calendar-mode="${v}" class="${calendarMode === v ? "selected" : ""}">${l}</button>`,
      )
      .join(
        "",
      )}</div></div><div id="calendar-body"></div><div class="calendar-help">Перетащите задачу на время · Потяните нижний край, чтобы изменить длительность</div></section><aside class="calendar-inbox" data-unschedule><div class="inbox-heading"><h2>Задачи</h2>${button("plus", "Добавить задачу без даты", "data-new")}</div><select id="calendar-project" aria-label="Фильтр календаря по списку"><option value="">Все списки</option>${state.projects.map((p) => `<option value="${esc(p.name)}" ${list === "project:" + p.name ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select><h3>Без расписания <span>${filtered(false).filter((t) => !t.start && (!list.startsWith("project:") || t.project === list.slice(8))).length}</span></h3><div class="unscheduled-tasks">${
      filtered(false)
        .filter(
          (t) =>
            !t.start &&
            (!list.startsWith("project:") || t.project === list.slice(8)),
        )
        .map((t) => taskCard(t))
        .join("") ||
      '<p class="inbox-empty">Задачи без даты появятся здесь. Перетащите их в календарь, чтобы выбрать время.</p>'
    }</div><button class="text-button inbox-add" data-new>＋ Добавить задачу</button><div class="inbox-tip">Планы меняются.<br>Просто передвиньте задачу.</div></aside></div>`;
  let items = calendarTasks().filter(
    (t) => !list.startsWith("project:") || t.project === list.slice(8),
  );
  $("#cal-today").onclick = () => {
    cursor = new Date();
    render();
  };
  $("#cal-prev").onclick = () => moveCalendar(-1);
  $("#cal-next").onclick = () => moveCalendar(1);
  $$("[data-calendar-mode]").forEach(
    (b) =>
      (b.onclick = () => {
        calendarMode = b.dataset.calendarMode;
        localStorage.setItem("tempo-calendar", calendarMode);
        render();
      }),
  );
  $("#calendar-project").onchange = (e) => {
    list = e.target.value ? "project:" + e.target.value : "all";
    render();
  };
  if (calendarMode === "month") {
    const first = monday(new Date(cursor.getFullYear(), cursor.getMonth(), 1));
    $("#calendar-body").innerHTML =
      `<div class="month-scroll"><div class="month-labels">${["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((x) => `<span>${x}</span>`).join("")}</div><div class="month-grid">${Array.from(
        { length: 42 },
        (_, i) => {
          const d = addDays(first, i),
            key = dateKey(d);
          return `<div class="month-cell ${d.getMonth() !== cursor.getMonth() ? "outside" : ""} ${key === today() ? "today" : ""}" data-drop-day="${key}"><button class="month-number" data-create-date="${key}">${d.getDate()}</button>${items
            .filter((t) => t.start.startsWith(key))
            .map((t) => taskCard(t, true))
            .join("")}</div>`;
        },
      ).join("")}</div></div>`;
  } else {
    const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
    $("#calendar-body").innerHTML =
      `<div class="week-outer ${days === 1 ? "single-day" : ""}" style="--days:${days}"><div class="week-head"><div class="time-zone">ВРЕМЯ</div>${dates.map((d) => `<button class="day-heading ${dateKey(d) === today() ? "today" : ""}" data-create-date="${dateKey(d)}"><span>${d.toLocaleDateString("ru", { weekday: "short" })}</span><b>${d.getDate()}</b></button>`).join("")}</div><div class="all-day-row"><span>Весь день</span>${dates
        .map((d) => {
          const key = dateKey(d);
          return `<div class="all-day-cell" data-drop-day="${key}" data-all-day="1">${items
            .filter((t) => t.all_day && t.start.startsWith(key))
            .map((t) => taskCard(t, true))
            .join("")}</div>`;
        })
        .join(
          "",
        )}</div><div class="time-scroll"><div class="time-grid"><div class="time-labels">${Array.from({ length: 24 }, (_, i) => `<span>${pad(i)}:00</span>`).join("")}</div>${dates
        .map((d) => {
          const key = dateKey(d);
          return `<div class="time-day ${key === today() ? "today" : ""}" data-day="${key}">${positionEvents(items.filter((t) => !t.all_day && t.start.startsWith(key)))}${key === today() ? `<div class="now-line" style="top:${new Date().getHours() * 60 + new Date().getMinutes()}px"><i></i></div>` : ""}</div>`;
        })
        .join("")}</div></div></div>`;
    const desiredScroll = calendarScroll;
    requestAnimationFrame(() => {
      const scroller = $(".time-scroll");
      if (scroller) scroller.scrollTop = desiredScroll;
    });
    $$("[data-day]").forEach(
      (el) =>
        (el.ondblclick = (e) => {
          if (e.target.closest(".task-row,.event-wrap")) return;
          const minutes = Math.max(
            0,
            Math.min(
              1410,
              Math.floor((e.clientY - el.getBoundingClientRect().top) / 30) *
                30,
            ),
          );
          openTask(
            null,
            el.dataset.day +
              "T" +
              pad(Math.floor(minutes / 60)) +
              ":" +
              pad(minutes % 60),
          );
        }),
    );
  }
  $$("[data-create-date]").forEach(
    (b) =>
      (b.onclick = () => openTask(null, b.dataset.createDate + "T09:00", true)),
  );
  $$("[data-drop-day]").forEach(
    (el) =>
      (el.ondblclick = (e) => {
        if (!e.target.closest(".task-row,button"))
          openTask(
            null,
            el.dataset.dropDay + "T09:00",
            calendarMode !== "month",
          );
      }),
  );
}
function positionEvents(items) {
  const ordered = [...items].sort(
    (a, b) => a.start.localeCompare(b.start) || b.duration - a.duration,
  );
  const groups = [];
  let group = [],
    end = 0;
  for (const t of ordered) {
    const mins = Number(t.start.slice(11, 13)) * 60 + Number(t.start.slice(14));
    if (group.length && mins >= end) {
      groups.push(group);
      group = [];
      end = 0;
    }
    group.push({ t, mins });
    end = Math.max(end, mins + t.duration);
  }
  if (group.length) groups.push(group);
  return groups
    .map((g) => {
      const lanes = [];
      for (const item of g) {
        let lane = lanes.findIndex((end) => end <= item.mins);
        if (lane < 0) lane = lanes.length;
        lanes[lane] = item.mins + item.t.duration;
        item.lane = lane;
      }
      return g
        .map(
          ({ t, mins, lane }) =>
            `<div class="event-wrap" style="top:${mins}px;height:${Math.max(28, Math.min(t.duration, 1440 - mins))}px;left:calc(${(lane / lanes.length) * 100}% + 2px);width:calc(${100 / lanes.length}% - 4px)">${taskCard(t, true)}<div class="resize-handle" data-resize="${t.id}" title="Потяните, чтобы изменить длительность"></div></div>`,
        )
        .join("");
    })
    .join("");
}
function moveCalendar(n) {
  cursor =
    calendarMode === "month"
      ? new Date(cursor.getFullYear(), cursor.getMonth() + n, 1)
      : addDays(cursor, (calendarMode === "week" ? 7 : 1) * n);
  render();
}
function openTask(task = null, start = null, allDay = false) {
  if (!canClose()) return;
  const t = task || {
    title: "",
    notes: "",
    project: list.startsWith("project:") ? list.slice(8) : "Входящие",
    priority: "normal",
    start:
      start || (["today", "week"].includes(list) ? today() + "T09:00" : null),
    duration: 60,
    done: 0,
    tags: tag ? [tag] : [],
    subtasks: [],
    repeat: "none",
    all_day: allDay,
    reminder: null,
  };
  selected = t.id || "new";
  dirty = false;
  draftSubtasks = t.subtasks.map((s) => ({ ...s }));
  $("#details").hidden = false;
  document.body.classList.add("details-open");
  $("#details").innerHTML =
    `<form id="detail-form"><div class="detail-top"><button type="button" id="detail-complete" class="detail-status ${t.done ? "finished" : ""}" ${!t.id ? "disabled" : ""}>${icon("check", 18)} ${t.done ? "Выполнено" : "Отметить выполненной"}</button>${button("close", "Закрыть задачу", 'type="button" id="detail-close"')}</div><div class="detail-scroll"><textarea id="detail-title" name="title" required maxlength="300" rows="2" placeholder="Название задачи" aria-label="Название задачи">${esc(t.title)}</textarea><div class="detail-properties"><label><span>${icon("list", 17)} Список</span><select name="project">${state.projects.map((p) => `<option ${p.name === t.project ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label><label><span>${icon("calendar", 17)} Дата</span><input name="date" type="date" value="${t.start?.slice(0, 10) || ""}"></label><label><span>${icon("focus", 17)} Время</span><input name="time" type="time" value="${t.start?.slice(11) || "09:00"}" ${t.all_day ? "disabled" : ""}></label><label class="all-day-setting"><span>Весь день</span><input name="all_day" type="checkbox" ${t.all_day ? "checked" : ""}></label><label><span>Длительность</span><select name="duration">${[15, 30, 45, 60, 90, 120, 180, 240, ...(![15, 30, 45, 60, 90, 120, 180, 240].includes(t.duration) ? [t.duration] : [])].map((n) => `<option value="${n}" ${t.duration === n ? "selected" : ""}>${n} мин</option>`).join("")}</select></label><label><span>${icon("flag", 17)} Приоритет</span><select name="priority">${Object.entries(
      priorityNames,
    )
      .map(
        ([v, l]) =>
          `<option value="${v}" ${t.priority === v ? "selected" : ""}>${l}</option>`,
      )
      .join(
        "",
      )}</select></label><label><span>${icon("repeat", 17)} Повтор</span><select name="repeat">${Object.entries(
      repeatNames,
    )
      .map(
        ([v, l]) =>
          `<option value="${v}" ${t.repeat === v ? "selected" : ""}>${l}</option>`,
      )
      .join(
        "",
      )}</select></label><label><span>${icon("bell", 17)} Напомнить</span><select name="reminder">${[
      ["", "Без напоминания"],
      [0, "В момент начала"],
      [5, "За 5 минут"],
      [15, "За 15 минут"],
      [30, "За 30 минут"],
      [60, "За час"],
      [1440, "За день"],
    ]
      .map(
        ([v, l]) =>
          `<option value="${v}" ${String(t.reminder ?? "") === String(v) ? "selected" : ""}>${l}</option>`,
      )
      .join(
        "",
      )}</select></label></div><label class="detail-label">Теги<input name="tags" value="${esc(t.tags.join(", "))}" placeholder="работа, идеи, важно"></label><label class="detail-label">Описание<textarea name="notes" rows="4" maxlength="10000" placeholder="Добавьте детали, ссылки или заметки…">${esc(t.notes)}</textarea></label><div class="subtasks-heading"><h3>Подзадачи</h3><span id="subtask-progress"></span></div><div id="subtasks"></div><div class="add-subtask">${icon("plus", 16)}<input id="subtask-input" placeholder="Добавить подзадачу" maxlength="300" aria-label="Новая подзадача"><button type="button" id="subtask-add">Добавить</button></div><p class="detail-note">Напоминания появляются, пока приложение открыто.${t.repeat !== "none" ? " После выполнения создаётся следующая задача." : ""}</p></div><div class="detail-footer">${t.id ? button("trash", "Удалить в корзину", 'type="button" id="detail-delete"') : ""}${t.id ? button("focus", "Начать фокус для задачи", 'type="button" id="detail-focus"') : ""}<span id="save-state">${t.id ? "Сохранено" : "Новая задача"}</span><button type="submit" class="primary">Сохранить</button></div></form>`;
  const form = $("#detail-form");
  renderSubtasks();
  form.oninput = () => {
    dirty = true;
    $("#save-state").textContent = "Не сохранено";
  };
  form.elements.all_day.onchange = () => {
    form.elements.time.disabled = form.elements.all_day.checked;
  };
  $("#detail-close").onclick = closeDetails;
  form.onsubmit = (e) => {
    e.preventDefault();
    saveDetail();
  };
  $("#detail-complete").onclick = () => saveDetail(!t.done);
  const addSubtask = () => {
    const input = $("#subtask-input"),
      title = input.value.trim();
    if (!title) return;
    draftSubtasks.push({ title, done: false });
    dirty = true;
    input.value = "";
    $("#save-state").textContent = "Не сохранено";
    renderSubtasks();
    input.focus();
  };
  $("#subtask-add").onclick = addSubtask;
  $("#subtask-input").onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addSubtask();
    }
  };
  if (t.id) {
    $("#detail-delete").onclick = () => deleteTask(t);
    $("#detail-focus").onclick = () => {
      if (!closeDetails()) return;
      navigate("focus");
      $("#focus-task").value = String(t.id);
    };
  }
  if (!task) $("#detail-title").focus();
}
function renderSubtasks() {
  $("#subtasks").innerHTML = draftSubtasks
    .map(
      (s, i) =>
        `<div class="subtask-row"><input type="checkbox" data-subcheck="${i}" aria-label="Выполнить подзадачу ${esc(s.title)}" ${s.done ? "checked" : ""}><input class="${s.done ? "done" : ""}" data-subtitle="${i}" aria-label="Название подзадачи" value="${esc(s.title)}" maxlength="300">${button("close", "Удалить подзадачу", `type="button" data-subdelete="${i}"`)}</div>`,
    )
    .join("");
  $("#subtask-progress").textContent = draftSubtasks.length
    ? draftSubtasks.filter((s) => s.done).length + " / " + draftSubtasks.length
    : "";
  $$("[data-subcheck]").forEach(
    (b) =>
      (b.onchange = () => {
        draftSubtasks[Number(b.dataset.subcheck)].done = b.checked;
        dirty = true;
        renderSubtasks();
      }),
  );
  $$("[data-subtitle]").forEach(
    (b) =>
      (b.oninput = () => {
        draftSubtasks[Number(b.dataset.subtitle)].title = b.value;
        dirty = true;
      }),
  );
  $$("[data-subdelete]").forEach(
    (b) =>
      (b.onclick = () => {
        draftSubtasks.splice(Number(b.dataset.subdelete), 1);
        dirty = true;
        $("#save-state").textContent = "Не сохранено";
        renderSubtasks();
      }),
  );
}
async function saveDetail(done) {
  const form = $("#detail-form");
  if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form));
  data.start = data.date
    ? data.date + "T" + (data.all_day ? "00:00" : data.time || "09:00")
    : null;
  data.all_day = Number(form.elements.all_day.checked);
  data.duration = Number(data.duration);
  data.reminder = data.reminder === "" ? null : Number(data.reminder);
  data.tags = data.tags
    .split(",")
    .map((s) => s.trim().replace(/^#/, ""))
    .filter(Boolean);
  data.subtasks = draftSubtasks.map((s) => ({ ...s, title: s.title.trim() }));
  delete data.date;
  delete data.time;
  if (done !== undefined) data.done = done;
  const save = form.querySelector("[type=submit]");
  save.disabled = true;
  try {
    const t = await api(
      "/tasks" + (selected === "new" ? "" : "/" + selected),
      selected === "new" ? "POST" : "PATCH",
      data,
    );
    dirty = false;
    await refresh();
    openTask(t);
    toast(
      done === true
        ? "Задача выполнена" +
            (t.repeat !== "none" ? " · следующий повтор создан" : "")
        : "Сохранено",
    );
  } catch (e) {
    toast(e.message);
  } finally {
    save.disabled = false;
  }
}
async function completeTask(t) {
  try {
    await patchTask(t.id, { done: !t.done });
    if (selected === t.id && !dirty)
      openTask(state.tasks.find((x) => x.id === t.id));
    toast(
      t.done
        ? "Задача возвращена в работу"
        : t.repeat !== "none"
          ? "Выполнено · следующая задача создана"
          : "Задача выполнена",
      async () => {
        await patchTask(t.id, { done: t.done });
        if (selected === t.id && !dirty)
          openTask(state.tasks.find((x) => x.id === t.id));
      },
    );
  } catch (e) {
    toast(e.message);
  }
}
async function deleteTask(t) {
  try {
    await api("/tasks/" + t.id, "DELETE");
    dirty = false;
    closeDetails();
    await refresh();
    toast("Задача перемещена в корзину", async () => {
      await api("/tasks/" + t.id + "/restore", "POST", {});
      await refresh();
    });
  } catch (e) {
    toast(e.message);
  }
}
function bindCommon() {
  $$("[data-open]").forEach(
    (b) =>
      (b.onclick = () =>
        openTask(state.tasks.find((t) => t.id === Number(b.dataset.open)))),
  );
  $$("[data-complete]").forEach(
    (b) =>
      (b.onclick = () =>
        completeTask(
          state.tasks.find((t) => t.id === Number(b.dataset.complete)),
        )),
  );
  $$("[data-new]").forEach((b) => (b.onclick = () => openTask()));
}
function renderMatrix() {
  const items = filtered(false);
  const urgent = (t) => t.start && t.start.slice(0, 10) <= today(),
    important = (t) => ["high", "medium"].includes(t.priority);
  const quadrants = [
    [
      "Сделать сейчас",
      "Важное и срочное",
      "red",
      (t) => important(t) && urgent(t),
    ],
    [
      "Запланировать",
      "Важное, не срочное",
      "blue",
      (t) => important(t) && !urgent(t),
    ],
    [
      "Делегировать",
      "Срочное, не важное",
      "amber",
      (t) => !important(t) && urgent(t),
    ],
    [
      "Когда-нибудь",
      "Не срочное, не важное",
      "green",
      (t) => !important(t) && !urgent(t),
    ],
  ];
  $("#content").innerHTML =
    `<div class="matrix-intro">Срочность определяется датой: сегодня или раньше. Важность — высоким или средним приоритетом.</div><div class="matrix">${quadrants
      .map(
        ([title, subtitle, color, test], i) =>
          `<section class="quadrant ${color}" data-quadrant="${i}"><div class="quadrant-heading"><div><h2>${title}</h2><p>${subtitle}</p></div><span>${items.filter(test).length}</span></div><div>${
            items
              .filter(test)
              .map((t) => taskCard(t))
              .join("") ||
            '<p class="quadrant-empty">Перетащите задачу сюда</p>'
          }</div></section>`,
      )
      .join("")}</div>`;
}
function renderFocus() {
  const t = state.timer,
    busy = ["running", "paused"].includes(t.status);
  $("#content").innerHTML =
    `<div class="focus-page"><div class="focus-heading"><span class="eyebrow">ОДНА ЗАДАЧА ЗА РАЗ</span><h2>Время сосредоточиться</h2><p>Поработайте без отвлечений, затем сделайте паузу.</p></div><div class="focus-card"><div class="segmented focus-modes"><button id="focus-mode" class="${t.mode !== "break" ? "selected" : ""}" ${busy ? "disabled" : ""}>Фокус</button><button id="break-mode" class="${t.mode === "break" ? "selected" : ""}" ${busy ? "disabled" : ""}>Перерыв</button></div><div class="timer-ring"><span id="timer-display">25:00</span><small id="timer-caption">Готовы начать?</small></div><label class="focus-task-label">Задача<select id="focus-task" ${busy ? "disabled" : ""}><option value="">Свободный фокус</option>${pending()
      .map(
        (task) =>
          `<option value="${task.id}" ${t.task_id === task.id ? "selected" : ""}>${esc(task.title)}</option>`,
      )
      .join(
        "",
      )}</select></label><label class="focus-duration">Продолжительность<input id="focus-minutes" type="number" min="1" max="120" value="${t.mode === "break" ? 5 : 25}" ${busy ? "disabled" : ""}> мин</label><div class="focus-controls">${busy ? `<button class="primary" id="timer-toggle">${icon(t.status === "running" ? "pause" : "play", 18)} ${t.status === "running" ? "Пауза" : "Продолжить"}</button><button id="timer-cancel">Остановить</button>` : '<button class="primary" id="timer-start">Начать</button>'}</div><p class="focus-hint">Завершённые сессии сохраняются в статистике. Остановка не засчитывает сессию.</p></div><div class="focus-summary"><div><strong>${state.focus_logs.filter((l) => dateKey(new Date(l.completed_at)) === today()).length}</strong><span>сессий сегодня</span></div><div><strong>${Math.round(state.focus_logs.filter((l) => dateKey(new Date(l.completed_at)) === today()).reduce((a, l) => a + l.seconds, 0) / 60)}</strong><span>минут фокуса</span></div></div><section class="focus-history"><h3>Последние сессии</h3>${
      state.focus_logs
        .slice(0, 5)
        .map(
          (l) =>
            `<div><span>${esc(l.title)}</span><small>${dateTitle(l.completed_at)} · ${Math.round(l.seconds / 60)} мин</small></div>`,
        )
        .join("") || "<p>Здесь появятся ваши завершённые сессии.</p>"
    }</section></div>`;
  let mode = t.mode || "focus";
  const setMode = (m) => {
    mode = m;
    $("#focus-mode").classList.toggle("selected", m === "focus");
    $("#break-mode").classList.toggle("selected", m === "break");
    $("#focus-minutes").value = m === "focus" ? 25 : 5;
    $("#timer-display").textContent = (m === "focus" ? "25" : "05") + ":00";
  };
  $("#focus-mode").onclick = () => setMode("focus");
  $("#break-mode").onclick = () => setMode("break");
  $("#focus-minutes").oninput = (e) => {
    if (!busy)
      $("#timer-display").textContent =
        pad(Number(e.target.value) || 0) + ":00";
  };
  if ($("#timer-start"))
    $("#timer-start").onclick = () =>
      focusAction({
        action: "start",
        minutes: Number($("#focus-minutes").value),
        task_id: $("#focus-task").value ? Number($("#focus-task").value) : null,
        mode,
      });
  if ($("#timer-toggle"))
    $("#timer-toggle").onclick = () =>
      focusAction({ action: t.status === "running" ? "pause" : "resume" });
  if ($("#timer-cancel"))
    $("#timer-cancel").onclick = () => focusAction({ action: "cancel" });
  updateTimerDisplay();
}
async function focusAction(data) {
  try {
    state.timer = await api("/focus", "POST", data);
    await refresh();
  } catch (e) {
    toast(e.message);
  }
}
function updateTimerDisplay() {
  const t = state.timer;
  if (!$("#timer-display")) return;
  if (t.status === "idle") return;
  const seconds =
    t.status === "running"
      ? Math.max(0, Math.ceil((t.ends_at - Date.now()) / 1000))
      : t.remaining || 0;
  $("#timer-display").textContent =
    pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60);
  $("#timer-caption").textContent =
    {
      running: t.mode === "break" ? "Время отдохнуть" : "В фокусе",
      paused: "На паузе",
      finished: "Сессия завершена",
    }[t.status] || "Готовы начать?";
  $(".timer-ring").style.setProperty(
    "--progress",
    (1 - seconds / (t.total_seconds || 1)) * 360 + "deg",
  );
}
function habitStreak(h) {
  const dates = new Set(
    state.habit_logs.filter((l) => l.habit_id === h.id).map((l) => l.day),
  );
  let d = new Date(),
    n = 0;
  if (!dates.has(dateKey(d))) d = addDays(d, -1);
  while (dates.has(dateKey(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}
function renderHabits() {
  const days = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i - 6)),
    checked = (h) =>
      state.habit_logs.some((l) => l.habit_id === h.id && l.day === today());
  $("#content").innerHTML =
    `<div class="habits-page"><div class="section-intro"><div><h2>Маленькие действия, каждый день</h2><p>${state.habits.filter(checked).length} из ${state.habits.length} привычек выполнено сегодня</p></div><button class="primary" id="new-habit">${icon("plus", 17)} Новая привычка</button></div><div class="habit-table"><div class="habit-table-head"><span>Привычка</span><div>${days.map((d) => `<span class="${dateKey(d) === today() ? "today" : ""}">${d.toLocaleDateString("ru", { weekday: "short" })}<b>${d.getDate()}</b></span>`).join("")}</div></div>${
      state.habits
        .map(
          (h) =>
            `<div class="habit-row"><div class="habit-name"><span class="habit-symbol" style="--habit-color:${h.color}">${icon("habit", 23)}</span><div><h3>${esc(h.title)}</h3><small>${habitStreak(h)} дней подряд</small></div></div><div class="habit-checks">${days
              .map((d) => {
                const key = dateKey(d),
                  done = state.habit_logs.some(
                    (l) => l.habit_id === h.id && l.day === key,
                  );
                return `<button class="habit-check ${done ? "checked" : ""}" style="--habit-color:${h.color}" data-habit="${h.id}" data-day="${key}" data-checked="${done}" aria-pressed="${done}" aria-label="${esc(h.title)}, ${key}: ${done ? "выполнено" : "не выполнено"}">${icon("check", 18)}</button>`;
              })
              .join("")}</div></div>`,
        )
        .join("") ||
      '<div class="empty"><div class="empty-icon">' +
        icon("habit", 36) +
        "</div><h2>Начните с одной привычки</h2><p>Например, читать 20 минут или выходить на прогулку.</p></div>"
    }</div><p class="page-note">Ежедневные привычки. Можно отмечать и исправлять последние 7 дней; история хранится в базе.</p></div>`;
  $("#new-habit").onclick = () =>
    smallDialog(
      "Новая привычка",
      "Что хотите делать каждый день?",
      async (title, color) => {
        await api("/habits", "POST", { title, color });
        await refresh();
      },
      true,
    );
  $$("[data-habit]").forEach(
    (b) =>
      (b.onclick = async () => {
        b.disabled = true;
        try {
          await api("/habits/" + b.dataset.habit + "/check", "POST", {
            day: b.dataset.day,
            done: b.dataset.checked !== "true",
          });
          await refresh();
        } catch (e) {
          toast(e.message);
          b.disabled = false;
        }
      }),
  );
}
function renderStats() {
  const tasks = activeTasks(),
    done = tasks.filter((t) => t.done),
    days = Array.from({ length: 14 }, (_, i) => addDays(new Date(), i - 13)),
    counts = days.map(
      (d) =>
        done.filter((t) => dateKey(new Date(t.completed_at)) === dateKey(d))
          .length,
    ),
    max = Math.max(3, ...counts),
    minutes = Math.round(
      state.focus_logs.reduce((a, l) => a + l.seconds, 0) / 60,
    );
  $("#content").innerHTML =
    `<div class="stats-page"><div class="section-intro"><div><h2>Ваш прогресс</h2><p>Каждая выполненная задача имеет значение.</p></div><a class="button" href="/api/export" download>${icon("download", 17)} Экспорт данных</a></div><div class="metrics">${[
      ["Выполнено", done.length, "за всё время", "check"],
      ["В работе", pending().length, "задач впереди", "tasks"],
      [
        "Выполнение",
        Math.round((done.length / (tasks.length || 1)) * 100) + "%",
        "от всех задач",
        "chart",
      ],
      ["Фокус", minutes, "минут без отвлечений", "focus"],
    ]
      .map(
        ([l, n, s, i]) =>
          `<section class="metric">${icon(i, 20)}<span>${l}</span><strong>${n}</strong><small>${s}</small></section>`,
      )
      .join(
        "",
      )}</div><div class="stats-grid"><section class="panel"><div class="panel-title"><h3>Выполненные задачи</h3><span>Последние 14 дней</span></div><div class="bar-chart">${days.map((d, i) => `<div class="bar-column"><b>${counts[i] || ""}</b><div style="height:${Math.max(3, (counts[i] / max) * 160)}px" title="${dateKey(d)}: ${counts[i]} задач"></div><span>${d.getDate()}</span></div>`).join("")}</div></section><section class="panel"><h3>По спискам</h3><div class="project-progress">${state.projects
      .map((p) => {
        const all = tasks.filter((t) => t.project === p.name),
          n = all.filter((t) => t.done).length;
        return `<div><div><span>${esc(p.name)}</span><small>${n} / ${all.length}</small></div><div class="progress-track"><i style="width:${(n / (all.length || 1)) * 100}%;background:${p.color}"></i></div></div>`;
      })
      .join(
        "",
      )}</div></section><section class="panel"><h3>Последние выполненные</h3>${
      done
        .sort((a, b) => b.completed_at.localeCompare(a.completed_at))
        .slice(0, 5)
        .map((t) => taskCard(t))
        .join("") ||
      '<p class="panel-empty">Ваши первые победы появятся здесь.</p>'
    }</section><section class="panel"><h3>Привычки</h3>${state.habits.map((h) => `<div class="habit-stat"><span>${esc(h.title)}</span><b>${habitStreak(h)} <small>дней подряд</small></b></div>`).join("") || '<p class="panel-empty">Добавьте привычку, чтобы отслеживать постоянство.</p>'}</section></div></div>`;
}
let drag = null,
  suppressClickUntil = 0;
document.addEventListener("pointerdown", (e) => {
  if (
    e.button !== 0 ||
    e.target.closest(".complete,input,select,textarea,#details")
  )
    return;
  const resize = e.target.closest("[data-resize]"),
    row = e.target.closest("[data-task]");
  if (!resize && !row) return;
  if (
    e.pointerType === "touch" &&
    !e.target.closest(".drag-handle,.resize-handle")
  )
    return;
  const t = state.tasks.find(
    (t) => t.id === Number(resize?.dataset.resize || row?.dataset.task),
  );
  if (!t || t.deleted_at) return;
  drag = {
    id: t.id,
    task: t,
    x: e.clientX,
    y: e.clientY,
    resize: !!resize,
    active: false,
    pointerId: e.pointerId,
    origin: e.target,
  };
});
document.addEventListener(
  "pointermove",
  (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (!drag.active && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6)
      return;
    if (!drag.active) {
      drag.active = true;
      document.body.classList.add("dragging");
      const ghost = document.createElement("div");
      ghost.id = "drag-ghost";
      ghost.textContent = drag.task.title;
      document.body.append(ghost);
      drag.ghost = ghost;
    }
    e.preventDefault();
    drag.ghost.style.left = e.clientX + 14 + "px";
    drag.ghost.style.top = e.clientY + 14 + "px";
    $$(".drop-target").forEach((el) => el.classList.remove("drop-target"));
    if (drag.resize) {
      const duration = Math.max(
        15,
        Math.min(
          1440,
          Math.round((drag.task.duration + e.clientY - drag.y) / 15) * 15,
        ),
      );
      drag.duration = duration;
      drag.ghost.textContent = duration + " мин";
      const wrap = document.querySelector(
        `[data-resize="${drag.id}"]`,
      )?.parentElement;
      if (wrap) wrap.style.height = duration + "px";
      return;
    }
    const el = document.elementFromPoint(e.clientX, e.clientY),
      zone = el?.closest(
        "[data-day].time-day,[data-drop-day],[data-unschedule],[data-quadrant]",
      );
    drag.drop = null;
    if (zone) {
      zone.classList.add("drop-target");
      if (zone.dataset.day) {
        const mins = Math.max(
          0,
          Math.min(
            1410,
            Math.floor((e.clientY - zone.getBoundingClientRect().top) / 30) *
              30,
          ),
        );
        drag.drop = {
          start:
            zone.dataset.day +
            "T" +
            pad(Math.floor(mins / 60)) +
            ":" +
            pad(mins % 60),
          all_day: 0,
        };
        drag.ghost.textContent =
          drag.task.title + " · " + drag.drop.start.slice(11);
      } else if (zone.dataset.dropDay) {
        drag.drop = {
          start:
            zone.dataset.dropDay +
            "T" +
            (zone.dataset.allDay
              ? "00:00"
              : drag.task.start?.slice(11) || "09:00"),
          all_day: zone.dataset.allDay ? 1 : drag.task.all_day,
        };
      } else if (zone.hasAttribute("data-unschedule"))
        drag.drop = { start: null, repeat: "none", reminder: null };
      else {
        const q = Number(zone.dataset.quadrant);
        drag.drop = {
          priority: q < 2 ? "high" : "normal",
          start:
            q === 0 || q === 2
              ? today() + "T09:00"
              : dateKey(addDays(new Date(), 1)) + "T09:00",
          all_day: 1,
        };
      }
    } else if (view === "tasks" && sort === "manual") {
      const row = el?.closest("[data-task]");
      if (row && Number(row.dataset.task) !== drag.id) {
        row.classList.add("drop-target");
        const ordered = sortTasks(
          listTasks().filter((t) => !t.done && t.id !== drag.id),
        );
        const index = ordered.findIndex(
          (t) => t.id === Number(row.dataset.task),
        );
        if (index >= 0) {
          const ids = ordered.map((t) => t.id);
          ids.splice(index, 0, drag.id);
          drag.drop = { reorder: ids };
        }
      }
    }
    const scroll = el?.closest(".time-scroll");
    if (scroll) {
      const r = scroll.getBoundingClientRect();
      if (e.clientY > r.bottom - 40) scroll.scrollTop += 12;
      if (e.clientY < r.top + 40) scroll.scrollTop -= 12;
    }
  },
  { passive: false },
);
async function endDrag(e, cancel = false) {
  if (!drag) return;
  const d = drag;
  drag = null;
  d.ghost?.remove();
  document.body.classList.remove("dragging");
  $$(".drop-target").forEach((el) => el.classList.remove("drop-target"));
  if (!d.active) return;
  suppressClickUntil = Date.now() + 350;
  e.preventDefault();
  if (cancel) {
    render();
    return;
  }
  const change = d.resize
    ? { duration: d.duration || d.task.duration }
    : d.drop;
  if (change) {
    try {
      if (change.reorder) {
        await api("/tasks/reorder", "POST", { ids: change.reorder });
        await refresh();
        toast("Порядок задач обновлён");
        return;
      }
      await patchTask(d.id, change);
      if (selected === d.id && !dirty)
        openTask(state.tasks.find((t) => t.id === d.id));
      toast(
        d.resize ? "Длительность обновлена" : "Задача перенесена",
        async () => {
          const previous = Object.fromEntries(
            Object.keys(change).map((k) => [k, d.task[k]]),
          );
          await patchTask(d.id, previous);
        },
      );
    } catch (err) {
      toast(err.message);
      render();
    }
  } else render();
}
document.addEventListener("pointerup", (e) => endDrag(e));
document.addEventListener("pointercancel", (e) => endDrag(e, true));
document.addEventListener(
  "click",
  (e) => {
    if (Date.now() < suppressClickUntil) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);
document.addEventListener("dragstart", (e) => {
  if (e.target.closest("[data-task]")) e.preventDefault();
});
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    document.body.classList.add("search-open");
    $("#search").focus();
    return;
  }
  if (e.key === "Escape") {
    closeDetails();
    document.body.classList.remove("sidebar-open", "search-open");
    return;
  }
  if (
    e.key.toLowerCase() === "n" &&
    !e.ctrlKey &&
    !e.metaKey &&
    !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName) &&
    !$("#small-dialog").open
  ) {
    e.preventDefault();
    openTask();
  }
});
window.addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});
let timerSyncing = false,
  reminderBusy = false;
setInterval(async () => {
  updateTimerDisplay();
  if (
    state.timer.status === "running" &&
    state.timer.ends_at <= Date.now() &&
    !timerSyncing
  ) {
    timerSyncing = true;
    try {
      state = await api("/state");
      if (view === "focus" || view === "stats") render();
      toast("Сессия завершена. Пора сделать паузу.");
    } catch (e) {
      toast(e.message);
    } finally {
      timerSyncing = false;
    }
  }
  if (reminderBusy) return;
  const due = pending().filter(
    (t) =>
      t.start &&
      t.reminder !== null &&
      t.notified_for !== t.start + "|" + t.reminder &&
      new Date(t.start).getTime() - t.reminder * 60000 <= Date.now() &&
      new Date(t.start).getTime() > Date.now() - 86400000,
  );
  if (!due.length) return;
  reminderBusy = true;
  try {
    for (const t of due.slice(0, 3)) {
      await api("/tasks/" + t.id + "/notify", "POST", {});
      t.notified_for = t.start + "|" + t.reminder;
      const box = document.createElement("div");
      box.className = "reminder-card";
      box.innerHTML = `${icon("bell", 20)}<button class="reminder-open"><strong>${esc(t.title)}</strong><span>${dateTitle(t.start)} · ${t.start.slice(11)}</span></button><button class="icon-button" aria-label="Закрыть напоминание">×</button>`;
      box.querySelector(".reminder-open").onclick = () => {
        openTask(t);
        box.remove();
      };
      box.querySelector(".icon-button").onclick = () => box.remove();
      $("#reminders").append(box);
    }
  } catch (e) {
    toast(e.message);
  } finally {
    reminderBusy = false;
  }
}, 1000);
refresh().catch((e) => {
  $("#content").innerHTML =
    '<div class="empty"><h2>Не удалось подключиться</h2><p>Запустите сервер и обновите страницу.</p></div>';
  toast(e.message);
});
