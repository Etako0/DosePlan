// DosePlan — offline demonstration. All dates use local time.
const $ = (s) => document.querySelector(s),
  main = $("main"),
  nav = $("nav"),
  modal = $("dialog");
const day = (d = new Date()) =>
  new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const date = (s, offset = 0) => {
  let d = new Date(s + "T12:00");
  d.setDate(d.getDate() + offset);
  return d;
};
const pretty = (s, short = false) =>
  date(s).toLocaleDateString("en-GB", {
    weekday: short ? undefined : "long",
    day: "numeric",
    month: "long",
  });
const clock = (t) =>
  `${+t.slice(0, 2) % 12 || 12}:${t.slice(3, 5)} ${+t.slice(0, 2) < 12 ? "AM" : "PM"}`;
const stamp = (n) => clock(new Date(n).toTimeString());
const safe = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
let today = day(),
  selected = today,
  weekly = true,
  draft,
  timer;
const seed = {
  meds: [
    {
      id: 1,
      name: "Medicine A",
      dose: "1 white tablet",
      qty: 1,
      form: "Tablet",
      notes: "Take with water",
      times: ["08:00", "20:00"],
      freq: "Every day",
      stock: 6,
      start: today,
      refill: day(date(today, -11)),
    },
    {
      id: 2,
      name: "Medicine B",
      dose: "1 tablet",
      qty: 1,
      form: "Tablet",
      notes: "After lunch",
      times: ["13:00"],
      freq: "Every day",
      stock: 25,
      start: today,
    },
  ],
  logs: {
    [today + "|1|08:00"]: {
      status: "Taken",
      amount: 1,
      name: "Medicine A",
      dose: "1 white tablet",
    },
  },
  care: "Active",
};
let db = seed;
try {
  db = JSON.parse(localStorage.dosePlan || "null") || seed;
} catch {}
function tell(msg) {
  clearTimeout(timer);
  $("#notice").textContent = msg;
  timer = setTimeout(() => ($("#notice").textContent = ""), 3500);
}
function save() {
  try {
    localStorage.dosePlan = JSON.stringify(db);
  } catch {
    tell("Storage unavailable. Changes last only in this tab.");
  }
}
save();
const paths = {
  Today: "M3 10L12 3L21 10V21H15V14H9V21H3Z",
  Medicines: "M8 6H21M8 12H21M8 18H21M3 6H4M3 12H4M3 18H4",
  History: "M3 4V10H9M3 10A9 9 0 1 1 4 17M12 7V12L16 14",
  Caregiver:
    "M2 21V18A6 6 0 0 1 14 18V21M8 11A4 4 0 1 0 8 3A4 4 0 1 0 8 11M16 4Q22 7 16 11M17 14Q22 15 22 21",
  bell: "M4 18H20L18 14V9A6 6 0 0 0 6 9V14ZM10 21H14",
  pill: "M5 11L11 5A5.65 5.65 0 0 1 19 13L13 19A5.65 5.65 0 0 1 5 11ZM8 8L16 16",
  back: "M15 6L9 12L15 18",
  next: "M9 6L15 12L9 18",
  edit: "M4 20L5 15L16 4L20 8L9 19ZM14 6L18 10",
  check: "M5 12L10 17L19 6",
  info: "M12 3A9 9 0 1 0 12 21A9 9 0 1 0 12 3M12 11V16M12 8V8.2",
  shield: "M12 3L20 6V12Q20 18 12 22Q4 18 4 12V6ZM8 12L11 15L16 9",
};
const icon = (k) =>
  `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const btn = (label, to, cls = "secondary", aria = "") =>
  `<button type="button" class="${cls}" data-to="${to}" ${aria ? 'aria-label="' + aria + '"' : ""}>${label}</button>`;
const row = (a, b) => `<div class="row">${a}${b}</div>`;
const back = (to) => btn(icon("back"), to, "icon", "Back");
const head = (title, to) => row(back(to), `<h1 class="grow">${title}</h1>`);
const title = (t, p) => `<h1>${t}</h1><p>${p}</p>`;
const symbol = (k = "pill") => `<span class="symbol">${icon(k)}</span>`;
const badge = (t, c = t) => `<span class="badge ${c}">${t}</span>`;
const note = (t, c = "mint", i = "info") =>
  `<div class="note ${c}">${icon(i)}<span>${t}</span></div>`;
const pair = (k, v) =>
  row(`<p>${k}</p>`, `<b style="text-align:right">${safe(v)}</b>`);
const field = (label, key, value = "", attrs = "") =>
  `<label>${label}<input name="${key}" value="${safe(value)}" ${attrs}></label>`;
const submit = (t) => `<button class="primary">${t}</button>`;
const pick = (label, key, options, v) =>
  `<label>${label}<select name="${key}">${options.map((o) => `<option ${o === v ? "selected" : ""}>${o}</option>`).join("")}</select></label>`;
const med = (id) => db.meds.find((m) => m.id == id);
const units = (m, n = m.stock) =>
  n + " " + m.form.toLowerCase() + (n === 1 ? "" : "s");
const occurs = (m, d) =>
  d >= m.start &&
  (m.freq === "Every day" ||
    (m.freq === "Weekdays" ? [1, 2, 3, 4, 5] : [0, 6]).includes(
      date(d).getDay(),
    ));
function supply(m) {
  let n = Math.floor(m.stock / (m.qty * m.times.length)),
    days = 0;
  while (n > 0 && days < 3660) {
    if (occurs(m, day(date(today, days)))) n--;
    days++;
  }
  return days === 3660
    ? "Over 10 years left"
    : days === 0
      ? m.stock
        ? "Less than a day left"
        : "Out of stock"
      : days + " day" + (days === 1 ? "" : "s") + " left";
}
const low = (m) => m.stock <= 3 * m.qty * m.times.length;
function doses(d = today) {
  const keys = new Set(
    Object.keys(db.logs).filter((k) => k.startsWith(d + "|")),
  );
  for (const m of db.meds)
    if (occurs(m, d)) for (const t of m.times) keys.add([d, m.id, t].join("|"));
  return [...keys]
    .map((k) => {
      const [, id, t] = k.split("|"),
        m = med(id),
        log = db.logs[k];
      return {
        k,
        t,
        m,
        name: safe(log?.name || m.name),
        dose: safe(log?.dose || m.dose),
        status: log?.status || (d < today ? "Unrecorded" : ""),
        until: log?.until,
      };
    })
    .sort((a, b) => a.t.localeCompare(b.t));
}
const count = (list, s) => list.filter((x) => x.status === s).length;
function doseCard(x, shared = false) {
  const { name, dose, t, status, until, k, m } = x;
  const detail = shared
    ? clock(t) + " · " + dose
    : dose +
      " · " +
      (status
        ? clock(t)
        : m.id === 1 && t === "20:00"
          ? "Evening"
          : safe(m.notes) || clock(t));
  const html = `<span class="row">${shared ? "" : symbol()}<span class="grow"><b class="name">${name}</b><span class="muted">${detail}</span></span>${badge(until ? stamp(until) : status || clock(t), status || "soft")}</span>`;
  return shared
    ? `<div class="card">${html}</div>`
    : btn(html, "dose/" + k, "card");
}
function home() {
  const list = doses(),
    n = count(list, "Taken"),
    h = new Date().getHours();
  const last = db.logs[db.last],
    current = list.find((x) => x.k === db.last);
  const msg = current?.until
    ? "Reminder set for " + stamp(last.until) + "."
    : current?.status === "Skipped"
      ? "Your " + clock(current.t) + " dose was skipped."
      : n === list.length && n
        ? "All doses recorded as taken."
        : n
          ? "You’re off to a good start."
          : "Your plan for today.";
  return (
    row(
      `<div class="grow"><h1>Good ${h < 12 ? "morning" : h < 18 ? "afternoon" : "evening"}, Abena</h1><p>${pretty(today)}</p></div>`,
      btn(icon("bell"), "alerts", "icon", "Notifications"),
    ) +
    `<section class="hero"><div class="grow"><strong>YOUR DAILY PLAN</strong><b class="big">${n} of ${list.length} doses taken</b><p>${msg}</p></div><div class="track"><div style="width:${(100 * n) / (list.length || 1)}%"></div></div></section>` +
    row("<h2>Today’s doses</h2>", btn("See history", "History", "")) +
    list.map((x) => doseCard(x)).join("") +
    db.meds
      .filter(low)
      .map((m) =>
        btn(
          icon("info") +
            `<span class="grow"><b>${safe(m.name)} is running low</b><span>${supply(m)} · View details</span></span>`,
          "details/" + m.id,
          "note warn",
        ),
      )
      .join("")
  );
}
function historyView() {
  const start = day(
    date(selected, weekly ? -((date(selected).getDay() + 6) % 7) : 0),
  );
  const days = Array.from({ length: weekly ? 7 : 1 }, (_, i) =>
    day(date(start, i)),
  ).filter((d) => d <= today);
  const logs = days
    .flatMap((d) => doses(d))
    .filter((x) => x.status && x.status !== "Snoozed");
  const upcoming = doses().filter((x) => !x.status || x.until);
  return (
    title("Dose history", "See what you’ve taken over time.") +
    `<div class="tabs"><button data-to="day" aria-pressed="${!weekly}">Day</button><button data-to="week" aria-pressed="${weekly}">Week</button></div>
 <section class="hero"><strong>${weekly ? "WEEK" : "DAY"}</strong><b class="big">${pretty(start, true)}${weekly ? " – " + pretty(day(date(start, 6)), true) : ""}</b><p>${["Taken", "Missed", "Skipped"].map((s) => count(logs, s) + " " + s.toLowerCase()).join(" · ")}</p></section>
 <label>Choose date<input type="date" id="date" value="${selected}" max="${today}"></label>` +
    days
      .reverse()
      .map((d) => {
        const records = logs.filter((x) => x.k.startsWith(d));
        return records.length || d === selected
          ? `<h2>${pretty(d)}</h2>` +
              (records.map((x) => doseCard(x)).join("") ||
                "<p>No recorded doses.</p>")
          : "";
      })
      .join("") +
    (days.includes(today) && upcoming.length
      ? `<div class="soft"><b>Coming up today</b>${upcoming.map((x) => (x.until ? stamp(x.until) : clock(x.t)) + "  " + x.name).join("<br>")}</div>`
      : "") +
    note("Tap a recorded dose to see details or update it.")
  );
}
// Medicine catalogue and two-step editor
function medicines() {
  return (
    title("Your medicines", "Your list, all in one place.") +
    btn("+ Add medicine", "new", "primary") +
    `<h2>${db.meds.length} medicines</h2>` +
    db.meds
      .map((m) =>
        btn(
          `<span class="row">${symbol()}<span class="grow"><b class="name">${safe(m.name)}</b><span class="muted">${safe(m.dose)} · ${m.times.map(clock).join(" & ")}</span></span>${icon("next")}</span>` +
            (low(m)
              ? `<b style="color:#835b18">Running low · ${supply(m)}</b>`
              : ""),
          "details/" + m.id,
          "card",
        ),
      )
      .join("")
  );
}
const info = (m) => pair("Form", m.form) + pair("Notes", m.notes || "None");
function details(m, updated) {
  return (
    head("Medicine details", "Medicines") +
    `<section class="card"><div class="row">${symbol()}<div class="grow"><b class="big">${safe(m.name)}</b>${safe(m.dose)}</div>${btn(icon("edit"), "edit/" + m.id, "icon", "Edit medicine")}</div><hr>${m.freq} · ${m.times.map(clock).join(" and ")}</section>
 <section class="${low(m) ? "warn" : "mint"}">${row("<b>" + (updated ? "Stock updated" : low(m) ? "Running low" : "In stock") + "</b>", badge(supply(m), "soft"))}
 <b class="big" style="color:var(--ink)">${units(m)} remaining</b><span>Based on your current schedule of ${units(m, m.qty * m.times.length)} per scheduled day.</span>
 ${btn("I refilled", "refill/" + m.id, "primary")}</section>
 <h2>Medicine information</h2><div class="card">${info(m)}${pair("Last refill", m.refill ? pretty(m.refill, true) : "None")}</div>`
  );
}
const stockAttrs = 'type="number" min="0" max="99999" step="any" required';
function refill(m) {
  return (
    head("Refill stock", "details/" + m.id) +
    `<p>${safe(m.name)}</p><div class="warn"><strong>CURRENT STOCK</strong><h2>${units(m)} · ${supply(m)}</h2></div>
 <form id="refill">${field("New amount in stock", "stock", "", stockAttrs + ' placeholder="60"')}<p>Enter the total number of ${m.form.toLowerCase()}s you have now.</p>
 ${note("We’ll update your next refill estimate using your schedule.") + submit("Update stock") + btn("Cancel", "details/" + m.id)}</form>`
  );
}
function editor(m) {
  return (
    head(
      m.id ? "Edit medicine" : "Add medicine",
      m.id ? "details/" + m.id : "Medicines",
    ) +
    `<p>Step 1 of 2 · Medicine details</p>${note("Use the information on your medicine label.")}
 <form id="editor">${field("Medicine name", "name", m.name, 'required maxlength="70" placeholder="Medicine A"')}
 ${field("Dose", "dose", m.dose, 'required maxlength="60" placeholder="1 tablet"')}
 ${pick("Form", "form", ["Tablet", "Capsule", "Drop", "Puff", "Sachet"], m.form)}
 ${field("Notes (optional)", "notes", m.notes, 'maxlength="150" placeholder="Take with water"')}
 <div class="soft"><b>Next · Schedule &amp; stock</b><p>Choose reminder times and enter the amount you have.</p></div>${submit("Continue")}</form>`
  );
}
function schedule(m) {
  return (
    head("Schedule & stock", "editor") +
    `<p>Step 2 of 2 · ${safe(m.name)}</p>
 <form id="schedule">${pick("How often", "freq", ["Every day", "Weekdays", "Weekends"], m.freq)}
 <b>Reminder times</b>${m.times.map((t, i) => row(`<input type="time" name="time" aria-label="Reminder time ${i + 1}" value="${t}" required>`, m.times.length > 1 ? btn("Remove", "remove/" + i, "", "Remove time " + (i + 1)) : "")).join("")}
 ${btn("+ Add another time", "more", "")}
 ${field(m.form + "s per dose", "qty", m.qty, 'type="number" min="0.01" max="9999" step="any" required')}
 ${field(m.form + "s in stock", "stock", m.stock, stockAttrs)}
 <p>Used to estimate when you need a refill.</p>${note("A low-stock notice appears at about three scheduled days left.") + submit("Review medicine")}</form>`
  );
}
function review(m) {
  return (
    head("Review medicine", "schedule") +
    `<p>Check the details before saving.</p>
 <section class="card"><b class="big">${safe(m.name)}</b>${safe(m.dose)}${info(m)}</section>
 <section class="card"><h3>Schedule</h3>${pair("Frequency", m.freq) + pair("Reminder times", m.times.map(clock).join(", ")) + pair("Per dose", units(m, m.qty)) + pair("Stock", units(m))}</section>` +
    note("You can change these details later.") +
    btn("Save medicine", "save", "primary") +
    btn("Back to edit", "editor")
  );
}
// Caregiver demonstration runs entirely on this device.
function care(manage) {
  const pending = db.care === "Pending",
    active = db.care === "Active";
  return (
    title(
      manage ? "Manage caregiver" : "Caregiver",
      manage
        ? "Manage who can see your dose status."
        : "Keep someone you trust in the loop.",
    ) +
    `<section class="hero">${row("<strong>" + (active ? "LINKED CAREGIVER" : "CAREGIVER") + "</strong>", badge(db.care, "Active"))}
 <b class="big">${pending ? "Invitation sent (demo)" : active ? "Family caregiver" : "No linked caregiver"}</b>
 <p>${pending ? "Waiting for " + safe(db.contact) + " to accept the invitation." : active ? "Can see your dose status and missed-dose alerts in this demo." : "Invite someone you trust."}</p></section>
 <h2>${active ? "What your caregiver can see" : "After they accept, they can see"}</h2>
 <div class="card">${[
   ["check", "Dose status", "Taken, missed or skipped"],
   ["bell", "Missed-dose alerts", "Shown in the shared plan"],
   ["Medicines", "Medicine list", "Names and scheduled times"],
 ]
   .map(([i, t, p]) =>
     row(symbol(i), `<div class="grow"><b>${t}</b><p>${p}</p></div>`),
   )
   .join("")}</div>` +
    note(
      "Local demo. No invitation, alert or health information leaves this browser.",
      "soft",
      "shield",
    ) +
    (manage
      ? btn("Invite caregiver", "invite") +
        (active || pending
          ? btn(
              active ? "Remove access" : "Cancel invitation",
              "unlink",
              "secondary danger",
            )
          : "") +
        btn("Back", "Caregiver")
      : btn("Manage caregiver", "manage") +
        (active
          ? btn("View shared care plan", "shared")
          : pending
            ? btn("Simulate acceptance", "accept")
            : btn("Invite caregiver", "invite", "primary")))
  );
}
function invite() {
  return (
    head("Invite caregiver", "manage") +
    `<p>Share dose status with someone you trust.</p><div class="mint"><h2>A little support, when you need it</h2>Your caregiver can see your dose status after accepting your invitation.</div>
 <form id="invite">${field("Email or phone number", "contact", "", 'required maxlength="100" placeholder="caregiver@example.com"')}
 ${note("Use a fictional contact. This replaces the current demo link. No message will be sent.", "soft") + submit("Send invitation (demo)") + btn("Not now", "manage")}</form>`
  );
}
function shared() {
  const list = doses(),
    miss = count(list, "Missed");
  return (
    title("Today’s care", pretty(today) + " · Mother’s plan") +
    `<div class="hero"><strong>DOSE STATUS</strong><b class="big">${count(list, "Taken")} taken, ${miss} missed</b><p>Check in if your family member needs support.</p></div><h2>Today’s doses</h2>` +
    list.map((x) => doseCard(x, true)).join("") +
    btn("Call to check in", "call", "primary") +
    btn("Back", "Caregiver")
  );
}
let screen = "Today",
  arg = "",
  origin = "Today";
function reminder(k) {
  const [d, id, t] = k.split("|"),
    m = med(id),
    log = db.logs[k],
    past = d !== today;
  return (
    row(
      back(origin) + '<b class="grow">Dose reminder</b>',
      badge(clock(t), "mint"),
    ) +
    title(
      log ? "Dose details" : "Time for your medicine",
      pretty(d) + " · " + clock(t),
    ) +
    `<section class="card"><div class="row">${symbol()}<div class="grow"><b class="big">${safe(log?.name || m.name)}</b>${safe(log?.dose || m.dose)}</div></div><hr>${safe(log?.notes ?? m.notes)}</section>
 <h2>${log ? "Recorded as " + log.status : "Have you taken this dose?"}</h2><p>Choose an option to update your plan.</p>` +
    (log?.status === "Taken"
      ? ""
      : btn(icon("check") + "Taken", "Taken", "primary")) +
    (past || log?.status === "Taken"
      ? ""
      : btn("Remind me in 10 minutes", "Snoozed")) +
    (log?.status === "Skipped" ? "" : btn("Skip this dose", "Skipped")) +
    (log?.status === "Missed" ? "" : btn("Mark as missed", "Missed")) +
    note(
      "This app tracks your medicine. It does not give medical advice.",
      "soft",
    )
  );
}
// Keep a single reversible change. Never restore unrelated caregiver settings.
let undoChange;
function checkpoint(message) {
  const { meds, logs, last } = structuredClone(db);
  undoChange = {
    message,
    restore() {
      Object.assign(db, { meds, logs, last });
    },
  };
}
function record(status) {
  checkpoint("Dose marked " + status.toLowerCase() + ".");
  const [d, id] = arg.split("|"),
    m = med(id),
    old = db.logs[arg];
  let amount = 0;
  if (old?.status === "Taken" && old.amount && old.version == m.version)
    m.stock += old.amount;
  if (status === "Taken" && d === today) {
    amount = Math.min(m.qty, m.stock);
    m.stock = +(m.stock - amount).toFixed(4);
  }
  db.logs[arg] = {
    name: old?.name || m.name,
    dose: old?.dose || m.dose,
    notes: old?.notes ?? m.notes,
    status,
    amount,
    version: m.version,
    until: status === "Snoozed" ? Date.now() + 600000 : null,
  };
  db.last = arg;
  save();
  go(origin === "History" ? "History" : "Today");
  tell(
    status === "Snoozed"
      ? "Reminder set. Keep this page open."
      : "Dose recorded as " + status.toLowerCase() + ".",
  );
}
// Navigation, confirmation and form handling
function ask(question, action, extra = "", label = "Confirm") {
  modal.innerHTML = `<form method="dialog"><h2 id="question">${safe(question)}</h2>${extra}${submit(label)}${btn("Cancel", "close")}</form>`;
  modal.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    modal.close();
    action();
  };
  modal.showModal();
}
function alerts() {
  return (
    head("Notifications", "Today") +
    note(
      "Fictional demo data only. Records stay in this browser. Reminders appear here while the page is open and active.",
    ) +
    doses()
      .filter((x) => !x.status || x.until)
      .map((x) => doseCard(x))
      .join("") +
    db.meds
      .filter(low)
      .map((m) => btn(safe(m.name) + " · " + supply(m), "details/" + m.id))
      .join("") +
    btn("Reset demo data", "reset")
  );
}
function go(route) {
  let [s, a] = route.split("/");
  if (s === "dose") origin = screen === "History" ? "History" : "Today";
  screen = s;
  arg = a;
  const m = med(a);
  const views = {
    Today: home,
    History: historyView,
    Medicines: medicines,
    Caregiver: () => care(false),
    manage: () => care(true),
    invite,
    shared,
    alerts,
    details: () => details(m, false),
    updated: () => details(m, true),
    refill: () => refill(m),
    editor: () => editor(draft),
    schedule: () => schedule(draft),
    review: () => review(draft),
    dose: () => reminder(a),
  };
  main.innerHTML = views[s]();
  if (["Today", "History", "Medicines", "Caregiver"].includes(s)) {
    main.insertAdjacentHTML(
      "beforeend",
      "<details><summary>Help and keyboard shortcuts</summary><label class=zoom><input type=checkbox id=zoom>Larger text</label><p>Open a dose on Today to record it. Select Undo to reverse the last dose or refill. Use History to correct older entries.</p><p>To add a medicine, open Medicines, choose Add medicine and follow the two steps. Review before saving.</p><p>Use Alt + Shift with 1 for Today, 2 for Medicines, 3 for History or 4 for Caregiver. Tab moves between controls. Enter selects a button.</p><p>Demo only. Use fictional details. Leave this page active for reminders.</p></details>",
    );
  }
  if (
    undoChange &&
    ["Today", "History", "updated", "details", "Medicines"].includes(s)
  ) {
    (
      main.querySelector("h1").closest(".row") || main.querySelector("h1")
    ).insertAdjacentHTML(
      "afterend",
      '<div class="row undo"><span>' +
        undoChange.message +
        "</span>" +
        btn("Undo", "undo", "") +
        "</div>",
    );
  }
  const tab = ["manage", "shared", "invite"].includes(s)
    ? "Caregiver"
    : ["details", "updated", "editor", "refill", "schedule", "review"].includes(
          s,
        )
      ? "Medicines"
      : s === "History"
        ? "History"
        : s === "Caregiver"
          ? s
          : "Today";
  nav.hidden = ["dose", "schedule", "review", "invite", "refill"].includes(s);
  nav.innerHTML = ["Today", "Medicines", "History", "Caregiver"]
    .map((t) => btn(icon(t) + t, t, ""))
    .join("");
  nav
    .querySelector('[data-to="' + tab + '"]')
    .setAttribute("aria-current", "page");
  document.documentElement.classList.toggle("large", !!db.large);
  if ($("#zoom")) $("#zoom").checked = !!db.large;
  document.title = $("h1").textContent + " · DosePlan";
  main.focus();
  window.scrollTo(0, 0);
}
function readSchedule(data) {
  draft.times = data.getAll("time");
  draft.freq = data.get("freq");
  draft.qty = data.get("qty");
  draft.stock = data.get("stock");
}
document.addEventListener("click", (e) => {
  const route = e.target.closest("[data-to]")?.dataset.to;
  if (!route) return;
  const [s, a] = route.split("/");
  if (s === "undo" && undoChange) {
    undoChange.restore();
    undoChange = null;
    save();
    go(
      screen === "updated" || screen === "details" ? "details/" + arg : screen,
    );
    return tell("Last change undone.");
  }
  if (s === "close") return modal.close();
  if (s === "call")
    return ask(
      "Call to check in",
      () => {
        location.href = "tel:" + $("#number").value;
      },
      field(
        "Phone number",
        "phone",
        "",
        'id="number" type="tel" required pattern="[+]?[0-9]{7,15}"',
      ) +
        "<p>Opens your device’s dialler. Enter digits only, with an optional leading +.</p>",
      "Open dialler",
    );
  if (s === "reset")
    return ask(
      "Replace all local DosePlan entries with the original demo?",
      () => {
        localStorage.removeItem("dosePlan");
        location.reload();
      },
    );
  if (s === "unlink")
    return ask("Remove this demo link or invitation?", () => {
      db.care = "None";
      delete db.contact;
      save();
      go("Caregiver");
    });
  if (s === "accept") {
    db.care = "Active";
    save();
    return go("Caregiver");
  }
  if (s === "week" || s === "day") {
    weekly = s === "week";
    go("History");
    return $(".tabs [aria-pressed=true]").focus();
  }
  if (s === "new" || s === "edit") {
    draft = a ? structuredClone(med(a)) : { times: ["08:00"], qty: 1 };
    return go("editor");
  }
  if (s === "more" || s === "remove") {
    readSchedule(new FormData($("#schedule")));
    if (s === "more") draft.times.push("");
    else draft.times.splice(+a, 1);
    go("schedule");
    return [...main.querySelectorAll("[type=time]")].at(-1).focus();
  }
  if (s === "save") {
    undoChange = null;
    const existing = med(draft.id);
    if (existing) {
      if (existing.stock !== draft.stock) draft.version = Date.now();
      Object.assign(existing, draft);
    } else db.meds.push({ ...draft, id: Date.now(), start: today });
    draft = null;
    save();
    go("Medicines");
    return tell("Medicine saved.");
  }
  if (["Taken", "Skipped", "Missed", "Snoozed"].includes(s)) {
    if (s === "Snoozed") return record(s);
    return ask(
      "Record " +
        (db.logs[arg]?.name || med(arg.split("|")[1]).name) +
        " at " +
        clock(arg.split("|")[2]) +
        " as " +
        s.toLowerCase() +
        "?",
      () => record(s),
    );
  }
  if (screen === "schedule" && s === "editor")
    readSchedule(new FormData($("#schedule")));
  if (screen === "editor" && !["editor", "schedule"].includes(s))
    return ask("Leave without saving this medicine?", () => go(route));
  go(route);
});
main.onchange = (e) => {
  if (e.target.id === "date" && e.target.value && e.target.validity.valid) {
    selected = e.target.value;
    go("History");
    $("#date").focus();
  }
};
main.oninput = (e) => e.target.setCustomValidity("");
function invalid(input, msg) {
  input.setCustomValidity(msg);
  input.reportValidity();
}
main.onsubmit = (e) => {
  e.preventDefault();
  const f = e.target,
    data = new FormData(f),
    v = Object.fromEntries(data);
  if (f.id === "editor") {
    for (const key of ["name", "dose"])
      if (!v[key].trim()) return invalid(f.elements[key], "Enter a value.");
    if (
      db.meds.some(
        (m) =>
          m.id !== draft.id &&
          m.name.toLowerCase() === v.name.trim().toLowerCase(),
      )
    )
      return invalid(
        f.elements.name,
        "Already listed. Edit that medicine or use a distinct name.",
      );
    Object.assign(draft, v, { name: v.name.trim() });
    go("schedule");
  } else if (f.id === "schedule") {
    readSchedule(data);
    const duplicate = draft.times.findIndex(
      (t, i) => draft.times.indexOf(t) !== i,
    );
    if (duplicate >= 0)
      return invalid(
        f.querySelectorAll("[name=time]")[duplicate],
        "Choose a different time.",
      );
    const explicit = draft.dose.match(
      /^([0-9]+(?:[.][0-9]+)?) +(?:white +)?(?:tablet|capsule|drop|puff|sachet)s?$/i,
    );
    if (explicit && +explicit[1] !== +v.qty)
      return invalid(
        f.elements.qty,
        "Check the quantity against the dose entered in step 1.",
      );
    draft.times.sort();
    draft.stock = +v.stock;
    draft.qty = +v.qty;
    go("review");
  } else if (f.id === "refill") {
    checkpoint("Stock updated.");
    Object.assign(med(arg), {
      stock: +v.stock,
      refill: today,
      version: Date.now(),
    });
    save();
    go("updated/" + arg);
    tell("Stock updated.");
  } else if (f.id === "invite") {
    const contact = v.contact.trim();
    if (
      !/^[^ @]+@[^ @]+[.][^ @]+$/.test(contact) &&
      !/^\+?[0-9]{7,15}$/.test(contact.replaceAll(" ", ""))
    )
      return invalid(
        f.elements.contact,
        "Enter an email address or 7 to 15 phone digits.",
      );
    db.contact = contact;
    db.care = "Pending";
    save();
    go("Caregiver");
  }
};
go("Today");
function checkReminders() {
  if (modal.open || document.hidden) return;
  if (today !== day()) {
    today = selected = day();
    undoChange = null;
    if (["Today", "History", "shared"].includes(screen)) go(screen);
  }
  const now = new Date(),
    time = now.toTimeString().slice(0, 5);
  // Completed records have a null deadline. Only a real snooze can expire.
  const overdue = Object.keys(db.logs).find((key) => {
    const { status, until } = db.logs[key];
    return status === "Snoozed" && Number.isFinite(until) && until > 0 && until <= now.getTime();
  });
  const due = overdue
    ? {
        k: overdue,
        m: med(overdue.split("|")[1]),
        t: overdue.split("|")[2],
        until: db.logs[overdue].until,
      }
    : doses().find((x) => !x.status && x.t === time && db.notified?.[x.k] !== true);
  if (!due) return;
  db.notified ??= {};
  db.notified[due.k] = true;
  if (due.until) {
    undoChange = null;
    delete db.logs[due.k];
    if (["Today", "History", "shared", "alerts"].includes(screen)) go(screen);
  }
  save();
  ask(
    "Dose reminder · " + due.m.name + " · " + clock(due.t),
    () => go("dose/" + due.k),
    "<p>Review your record before making a change.</p>",
    "View dose",
  );
}
setInterval(checkReminders, 3000);
document.addEventListener("visibilitychange", checkReminders);

document.addEventListener("keydown", (event) => {
  if (
    !event.altKey ||
    !event.shiftKey ||
    modal.open ||
    !["Today", "History", "Medicines", "Caregiver"].includes(screen) ||
    event.target.matches("input,select,textarea")
  )
    return;
  const route = {
    Digit1: "Today",
    Digit2: "Medicines",
    Digit3: "History",
    Digit4: "Caregiver",
  }[event.code];
  if (route) {
    event.preventDefault();
    go(route);
  }
});

document.addEventListener("change", (e) => {
  if (e.target.id === "zoom") {
    db.large = e.target.checked;
    document.documentElement.classList.toggle("large", db.large);
    save();
  }
});
