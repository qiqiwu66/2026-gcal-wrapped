(() => {
  const W = window.WRAPPED;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const DOW = ["S", "M", "T", "W", "T", "F", "S"];
  const toDate = iso => { const [y, m, d] = iso.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
  const fmt = (iso, o = { month: "short", day: "numeric" }) => toDate(iso).toLocaleDateString("en-US", o);
  const fmtLong = iso => fmt(iso, { weekday: "short", month: "short", day: "numeric" });
  const num = n => Number(n).toLocaleString("en-US");
  const minsToClock = m => { const h = Math.floor(m / 60), mm = m % 60; return `${(h + 11) % 12 + 1}${mm ? ":" + String(mm).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`; };
  const hourLabel = h => (h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`);
  const daily = W.daily;
  const dayMap = Object.fromEntries(daily.map(d => [d.d, d]));

  const KIND_COLOR = { food: "var(--s2)", movement: "var(--s3)", social: "var(--s1)", calls: "var(--s4)", solo: "var(--s5)", other: "var(--other)" };
  const KIND_NAME = { food: "Food", movement: "Movement", social: "Hanging out", calls: "Calls", solo: "Solo", other: "Other" };
  const SEQ = ["var(--r1)", "var(--r2)", "var(--r3)", "var(--r4)", "var(--r5)", "var(--r6)"];
  const seq = (v, max) => (v <= 0 ? "var(--q0)" : SEQ[Math.min(SEQ.length - 1, Math.floor((v / max) * SEQ.length - 1e-9))]);

  // ---------- tooltip ----------
  const tip = $("#tip");
  document.addEventListener("mousemove", e => {
    const t = e.target.closest("[data-tip]");
    if (!t) return tip.classList.remove("on");
    tip.innerHTML = t.dataset.tip;
    tip.classList.add("on");
    const r = tip.getBoundingClientRect();
    let x = e.clientX + 14, y = e.clientY + 14;
    if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
    if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  });
  const tipHTML = (title, rows = [], muted = "") =>
    esc(`<h4>${esc(title)}</h4>${rows.map(r => `<div class="row">${r.c ? `<i style="background:${r.c}"></i>` : ""}${esc(r.t)}</div>`).join("")}${muted ? `<div class="muted">${esc(muted)}</div>` : ""}`);

  // ---------- generic vertical bar chart (SVG) ----------
  function bars({ data, h = 160, color = "var(--sec)", hl = -1, xEvery = 1, unit = "", yTicks = 3, labelHl = true }) {
    const w = 1000, pad = { l: 34, r: 6, t: 18, b: 22 };
    const max = Math.max(...data.map(d => d.v)) || 1;
    const raw = max / yTicks, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const tick = [1, 2, 2.5, 3, 4, 5, 6, 8, 10].map(m => m * mag).find(t => t >= raw);
    const nice = tick * yTicks;
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b, bw = iw / data.length;
    const gap = Math.min(4, bw * 0.25);
    let s = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:${h}px" class="chart">`;
    for (let i = 0; i <= yTicks; i++) {
      const v = (nice / yTicks) * i, y = pad.t + ih - (v / nice) * ih;
      s += `<g class="grid"><line x1="${pad.l}" x2="${w - pad.r}" y1="${y}" y2="${y}"/></g>`;
    }
    data.forEach((d, i) => {
      const x = pad.l + i * bw + gap / 2, bh = (d.v / nice) * ih, y = pad.t + ih - bh;
      const r = Math.min(4, (bw - gap) / 2, bh);
      const fill = d.color || color;
      if (d.v > 0) s += `<path class="bar ${i === hl ? "hl" : ""}" fill="${fill}" d="M${x},${pad.t + ih} V${y + r} q0,-${r} ${r},-${r} H${x + bw - gap - r} q${r},0 ${r},${r} V${pad.t + ih} Z"/>`;
      s += `<rect class="hit" x="${pad.l + i * bw}" y="${pad.t}" width="${bw}" height="${ih + pad.b}" data-tip="${d.tip || ""}"/>`;
      if (i === hl && labelHl) s += `<text class="vlab" x="${x + (bw - gap) / 2}" y="${y - 5}" text-anchor="middle">${num(d.v)}${unit}</text>`;
    });
    s += `<line class="base" x1="${pad.l}" x2="${w - pad.r}" y1="${pad.t + ih}" y2="${pad.t + ih}"/>`;
    s += "</svg>";
    // axis labels as HTML overlay (SVG text would stretch with preserveAspectRatio=none)
    const yl = [...Array(yTicks + 1)].map((_, i) => {
      const v = (nice / yTicks) * i;
      return `<span style="position:absolute;left:0;width:28px;text-align:right;top:${((pad.t + ih - (v / nice) * ih) / h) * 100}%;transform:translateY(-50%)">${num(Math.round(v * 10) / 10)}</span>`;
    }).join("");
    const xl = data.map((d, i) => (i % xEvery === 0 && d.x ? `<span style="position:absolute;bottom:0;left:${((pad.l + (i + 0.5) * bw) / w) * 100}%;transform:translateX(-50%);white-space:nowrap">${d.x}</span>` : "")).join("");
    // highlighted value label also as HTML to avoid stretching
    s = s.replace(/<text class="vlab"[^>]*>[^<]*<\/text>/g, "");
    let hlLab = "";
    if (hl >= 0 && labelHl) {
      const d = data[hl], bh = (d.v / nice) * ih;
      hlLab = `<span style="position:absolute;left:${((pad.l + (hl + 0.5) * bw) / w) * 100}%;top:${((pad.t + ih - bh) / h) * 100}%;transform:translate(-50%,-125%);color:var(--ink-2)">${num(Math.round(d.v * 10) / 10)}${unit}</span>`;
    }
    return `<div class="barwrap t-label" style="position:relative">${s}${yl}${xl}${hlLab}</div>`;
  }

  const board = (id, title, sub, body, tag = "") =>
    `<section class="board" id="${id}">${title ? `<div class="board-h"><h2>${title}</h2><span class="sub">${sub}</span>${tag ? `<span class="tag">${tag}</span>` : ""}</div>` : ""}${body}</section>`;
  const stat = (n, lbl, opts = {}) =>
    `<div class="cell stat ${opts.cls || ""}">${opts.h ? `<div class="cell-h">${opts.h}</div>` : ""}<div class="num ${opts.circle ? "circle" : ""}">${n}</div>${lbl ? `<div class="lbl">${lbl}</div>` : ""}</div>`;
  const sections = [];

  // ================= 1. OVERVIEW =================
  {
    const cal = W.calendars;
    const CAL_LIST = [
      ["Primary", "var(--cal-primary)", "events & plans with people"],
      ["Blocking Out Time", "var(--cal-blocking)", "blocking out time & notes to myself"],
      ["alana.t.wu", "var(--cal-alana)", "interviews & professional things"],
    ];
    const calList = `<ul class="cal-list">${CAL_LIST.map(([n, c, d]) =>
      `<li><span class="chip" style="background:${c}">${esc(n)} <span class="x">${cal[n] || 0}</span></span><span class="cal-desc">${esc(d)}</span></li>`).join("")}</ul>`;
    sections.push({ id: "overview", name: "Overview", color: "var(--accent)", html: board("overview", "", "", `
      <div class="cells" style="--cols:5">
        ${stat(num(W.total), "", { h: "Events" })}
        ${stat(num(W.hoursRaw), "", { h: "Hours scheduled" })}
        ${stat(W.avgBlockedPerDay, "", { h: "Hrs blocked out per day" })}
        ${stat(W.avgEventsPerDay, "", { h: "Avg # events per day" })}
        ${stat(`${W.emptyDays.length}/${W.daily.length}`, "", { h: "Days without plans" })}
        <div class="cell full"><div class="cell-h left">Calendars</div>${calList}</div>
      </div>`) });

  }

  // ================= 2. EVERY DAY (year view) =================
  {
    const maxN = Math.max(...daily.map(d => d.n)), maxH = Math.max(...daily.map(d => d.h));
    const busiest = W.busiest;
    const monthsHTML = mode => MONTH.map((mn, mi) => {
      const first = new Date(2026, mi, 1), days = new Date(2026, mi + 1, 0).getDate();
      const md = daily.filter(d => +d.d.slice(5, 7) === mi + 1);
      const total = mode === "n" ? md.reduce((a, d) => a + d.n, 0) : Math.round(md.reduce((a, d) => a + d.h, 0));
      let g = DOW.map(x => `<div class="dow">${x}</div>`).join("") + "<div></div>".repeat(first.getDay());
      for (let day = 1; day <= days; day++) {
        const iso = `2026-${String(mi + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const d = dayMap[iso];
        if (!d) { g += `<div class="day future">${day}</div>`; continue; }
        const v = mode === "n" ? d.n : d.h, max = mode === "n" ? maxN : maxH;
        const bg = seq(v, max), dark = v > 0 && v / max > 0.5;
        const cls = `day ${d.n === 0 ? "zero" : ""} ${dark ? "dark" : ""}`;
        const t = tipHTML(fmtLong(iso), d.t.slice(0, 6).map(x => ({ t: x, c: "var(--cal-primary)" })),
          d.n === 0 ? "Nothing scheduled" : `${d.n} event${d.n > 1 ? "s" : ""} · ${d.h.toFixed(1)} hrs blocked${d.t.length < d.n ? ` · +${d.n - d.t.length} more` : ""}`);
        g += `<div class="${cls}" style="${d.n ? `background:${bg}` : ""}" data-tip="${t}">${day}</div>`;
      }
      return `<div class="month"><div class="month-h">${mn}<span>${num(total)}${mode === "n" ? " events" : " hrs"}</span></div><div class="mgrid">${g}</div></div>`;
    }).join("");
    const legend = mode => {
      const max = mode === "n" ? maxN : maxH, unit = mode === "n" ? "events" : "h";
      const range = i => {
        if (mode === "n") {
          const lo = Math.floor((i * max) / SEQ.length) + 1, hi = Math.floor(((i + 1) * max) / SEQ.length);
          return lo >= hi ? `${hi} ${hi === 1 ? "event" : "events"}` : `${lo}–${hi} events`;
        }
        return `${((i * max) / SEQ.length).toFixed(1)}–${(((i + 1) * max) / SEQ.length).toFixed(1)} hrs blocked`;
      };
      const zero = `<i class="sw-zero" data-tip="${tipHTML(mode === "n" ? "0 events" : "0 hrs blocked")}"></i>`;
      return `<div class="legend">fewest${zero}${SEQ.map((c, i) => `<i style="background:${c}" data-tip="${tipHTML(range(i))}"></i>`).join("")}most</div>`;
    };
    const wk = W.weekly.map(w => ({ v: w.n, x: +w.w.slice(8, 10) <= 7 ? MON[+w.w.slice(5, 7) - 1] : "", tip: tipHTML(`Week of ${fmt(w.w)}`, [{ t: `${w.n} events` }, { t: `${w.h} hrs blocked` }]) }));
    const wkMax = wk.reduce((b, d, i) => (d.v > wk[b].v ? i : b), 0);
    wk[wkMax].color = "var(--sec-dark)";
    const bw = W.weekly[wkMax];
    const mo = W.monthly.map((m, i) => ({ v: m.n, x: MON[i], tip: tipHTML(MONTH[i], [{ t: `${m.n} events` }, { t: `${m.h} hrs blocked` }], `${(m.n / m.days).toFixed(1)} events/day`) }));
    const moMax = mo.reduce((b, d, i) => (d.v > mo[b].v ? i : b), 0);
    mo[moMax].color = "var(--sec-dark)";
    const toggle = `<div class="seg" id="timeSeg"><button class="on" data-p="day">Day</button><button data-p="week">Week</button><button data-p="month">Month</button></div>`;
    sections.push({ id: "days", name: "Events over time", html: board("days", "Events over time", "", `
      <div class="time-panel" data-p="day">
        <div class="legend-row">${legend("n")}</div>
        <div class="day-split">
          <div class="year" id="yearGrid">${monthsHTML("n")}</div>
          <div class="cell"><div class="cell-h left">Busiest day</div>
            <div class="callout-big">${busiest.n} events</div><div class="callout-title">${fmtLong(busiest.d)}</div>
            <ul class="bullets">${busiest.titles.map(t => `<li>${esc(t)}</li>`).join("")}</ul></div>
        </div>
      </div>
      <div class="time-panel" data-p="week" hidden>
        <div class="cells" style="--cols:1">
          <div class="cell"><div class="cell-h left">Events per week</div>${bars({ data: wk, h: 220, hl: wkMax })}</div>
          <div class="cell"><div class="cell-h left">Busiest week</div>
            <div class="callout-title">Week of ${fmtLong(bw.w)} - ${bw.n} events</div></div>
        </div>
      </div>
      <div class="time-panel" data-p="month" hidden>
        <div class="cells" style="--cols:1">
          <div class="cell"><div class="cell-h left">Events per month</div>${bars({ data: mo, h: 220, hl: moMax })}</div>
        </div>
      </div>`, toggle), mount() {
        $("#timeSeg").addEventListener("click", e => {
          const b = e.target.closest("button"); if (!b) return;
          [...$("#timeSeg").children].forEach(x => x.classList.toggle("on", x === b));
          document.querySelectorAll("#days .time-panel").forEach(p => (p.hidden = p.dataset.p !== b.dataset.p));
        });
      } });
  }

  // ================= 4. TIMING =================
  {
    const T = W.timing;
    const fh = Object.fromEntries(T.firstHist);
    const firstData = [];
    for (let m = 7 * 60; m <= 20 * 60; m += 30) firstData.push({ v: fh[m] || 0, x: m % 120 === 0 ? minsToClock(m) : "", tip: tipHTML(`${minsToClock(m)} – ${minsToClock(m + 30)}`, [{ t: `${fh[m] || 0} days started here` }]) });
    const fMax = firstData.reduce((b, d, i) => (d.v > firstData[b].v ? i : b), 0);
    sections.push({ id: "timing", name: "When my days started", color: "var(--s4)", html: board("timing", "When my days started", "", `
      <div class="cells" style="--cols:4">
        ${stat(T.avgFirst, "", { h: "Avg start of first event" })}
        ${stat(T.avgFirstWeekday, "", { h: "On weekdays" })}
        ${stat(T.avgFirstWeekend, "", { h: "On weekends" })}
        ${stat(T.earliest.time, "", { h: "Earliest start" })}
      </div>
      <div class="cells" style="--cols:1">
        <div class="cell"><div class="cell-h left">Start time for first event of the day</div>${bars({ data: firstData, h: 220, hl: fMax })}</div>
      </div>
      <div class="cells" style="--cols:1">
        <div class="cell"><div class="cell-h left">Earliest starts</div><ul class="agenda">${T.earlyBirds.slice(0, 3).map(e => `<li class="timed"><div class="date"><b>${e.time}</b></div><div><span class="chip">${esc(e.t)}</span></div></li>`).join("")}</ul></div>
      </div>`) });
  }

  // ================= 5. PLACES =================
  {
    const max = Math.max(...W.places.map(p => p.h));
    const rows = W.places.map(p => `<div class="hrow" data-tip="${tipHTML(p.place, [{ t: `${p.h} hours` }])}">
        <div class="name">${esc(p.place)}</div><div class="track"><b style="width:${(p.h / max) * 100}%"></b></div><div class="val">${Math.round(p.h)} hrs</div></div>`).join("");
    sections.push({ id: "places", name: "Where my hours went", color: "var(--s3)", html: board("places", "Where my hours went", "", `
      <div class="cells" style="--cols:3">
        <div class="cell span2"><div class="hbars">${rows}</div></div>
        <div class="cell">
          <div class="stat" style="text-align:left"><div class="cell-h left">Days traveling</div><div class="num">${W.tripDays}</div><div class="lbl">Egypt, Jordan, Chicago, Scotland, Dalian, Pittsburgh, Catskills</div></div>
        </div>
      </div>`) });
  }

  // ================= 7. PEOPLE =================
  {
    const P = W.people;
    const maxN = P[0].n;
    const AV = ["#3f51b5", "#9e69af", "#0b8043", "#f4511e", "#039be5", "#e67c73", "#33b679", "#8e24aa", "#f6bf26", "#616161", "#ad1457", "#7986cb"];
    const kinds = ["food", "movement", "social", "calls", "solo", "other"];
    const legend = `<div class="legend" style="padding:12px 22px;border-bottom:1px solid var(--line)">${kinds.map(k => `<i style="background:${KIND_COLOR[k]}"></i>${KIND_NAME[k]}<span class="gap"></span>`).join("")}</div>`;
    const rows = P.map((p, i) => {
      const tipRows = kinds.filter(k => p.kinds[k]).map(k => ({ c: KIND_COLOR[k], t: `${KIND_NAME[k]}: ${p.kinds[k]}` }));
      const stack = kinds.filter(k => p.kinds[k]).map(k => `<span style="width:${(p.kinds[k] / maxN) * 100}%;background:${KIND_COLOR[k]}"></span>`).join("");
      return `<tr data-tip="${tipHTML(p.name, tipRows)}">
        <td><div class="who"><span class="avatar" style="background:${AV[i % AV.length]}">${esc(p.name[0])}</span>${esc(p.name)}</div></td>
        <td class="n">${p.n}</td>
        <td><div class="stack">${stack}</div></td>
        <td><div class="ex">${p.examples.map(esc).join(" · ")}</div></td></tr>`;
    }).join("");
    sections.push({ id: "people", name: "My people", color: "var(--cal-primary)", html: board("people", "Time with people", "", `
      ${legend}
      <div style="padding:4px 10px 8px"><table class="ptable"><colgroup><col style="width:18%"><col style="width:10%"><col style="width:34%"><col></colgroup><tr><th>Name</th><th>Events</th><th>What we did</th><th>Examples</th></tr>${rows}</table></div>`) });
  }

  // ================= 8. HEALTH =================
  {
    const H = W.health;
    const TYPES = [
      ["Shins & crutches", "var(--sec)"],
      ["Physical therapy", "var(--sec)"],
      ["Finger PT", "var(--sec)"],
      ["Doctor & scans", "var(--sec)"],
      ["Massage", "var(--sec)"],
    ];
    const pos = iso => { const d = toDate(iso); return ((d - new Date(2026, 0, 1)) / (365 * 864e5)) * 100; };
    const lanes = TYPES.map(([t, c]) => {
      const evs = H.events.filter(e => e.type === t);
      return `<div class="lane-name"><i style="background:${c}"></i>${t}<small>${evs.length}</small></div>
        <div class="lane">${evs.map(e => `<span class="tick" style="left:${pos(e.d)}%;background:${c}" data-tip="${tipHTML(fmtLong(e.d), [{ t: e.title }])}"></span>`).join("")}</div>`;
    }).join("");
    sections.push({ id: "health", name: "Health", color: "#ec4647", html: board("health", "Health", "", `
      <div class="day-split">
        <div class="cell" style="padding:16px 22px 10px">
          <div class="lanes">${lanes}<div></div><div class="lane-months">${MON.map(m => `<span>${m}</span>`).join("")}</div></div>
        </div>
        ${stat(H.events.filter(e => /crutch/i.test(e.title) && !/(get|buy) crutches/i.test(e.title)).length, "", { h: "# times I reminded myself to use crutches" })}
      </div>`) });
  }

  // ================= 9. SLEEP =================
  {
    const S = W.sleep;
    const sm = S.monthly.map((v, i) => ({ v, x: MON[i], tip: tipHTML(MONTH[i], [{ t: `${v} sleep mentions` }]) }));
    const sMax = sm.reduce((b, d, i) => (d.v > sm[b].v ? i : b), 0);
    sections.push({ id: "sleep", name: "Sleep", color: "var(--s7, #6a4ce2)", html: board("sleep", "Sleep", "", `
      <div class="cells" style="--cols:4">
        ${stat(S.n, "", { h: "Times I mentioned sleep" })}
        ${stat(S.tenHours, "", { h: "Times I told myself to sleep 10 hrs" })}
        ${stat(S.titles.find(t => t[0] === "nap")?.[1] || 0, "", { h: "Naps scheduled" })}
        ${stat(S.monthly[4], "", { h: "Mentions in May" })}
      </div>
      <div class="cells" style="--cols:2">
        <div class="cell"><div class="cell-h left">Sleep mentions per month</div>${bars({ data: sm, h: 190, hl: sMax })}</div>
        <div class="cell"><div class="cell-h left">How I phrased it</div>
          <div class="chips">${S.titles.map(([t, n]) => `<span class="chip blocking">${esc(t)}${n > 1 ? ` <span class="x">×${n}</span>` : ""}</span>`).join("")}</div></div>
      </div>`) });
  }

  // ================= 10. HOURS =================
  {
    const mh = W.monthly.map((m, i) => ({ v: +(m.h / m.days).toFixed(1), x: MON[i], tip: tipHTML(MONTH[i], [{ t: `${m.h} hrs blocked total` }, { t: `${(m.h / m.days).toFixed(1)} hrs per day` }]) }));
    const mMax = mh.reduce((b, d, i) => (d.v > mh[b].v ? i : b), 0);
    sections.push({ id: "hours", name: "Hours planned", color: "var(--q5)", html: board("hours", "Hours planned", "", `
      <div class="cells" style="--cols:4">
        ${stat(num(W.hoursRaw), "", { h: "Hours scheduled" })}
        ${stat(num(W.hoursBlocked), "", { h: "Hours blocked (overlaps merged)" })}
        ${stat(W.avgBlockedPerDay, "", { h: "Avg hrs blocked per day" })}
        ${stat(Math.round((W.avgBlockedPerDay / 16) * 100) + "%", "", { h: "Avg share of a 16-hr waking day" })}
      </div>
      <div class="cells" style="--cols:1">
        <div class="cell"><div class="cell-h left">Average hours blocked per day, by month</div>${bars({ data: mh, h: 190, hl: mMax, unit: " hrs" })}</div>
      </div>`) });
  }

  // ---------- render ----------
  $("#main").innerHTML = sections.map(s => s.html).join("");
  sections.forEach(s => s.mount && s.mount());
  const RAINBOW = ["#8e24aa", "#7e57c2", "#3f51b5", "#039be5", "#0b8043", "#7cb342", "#f6bf26", "#fb8c00", "#f4511e", "#e53935"];
  const navSections = sections.filter(s => s.nav !== false);
  navSections.forEach((s, i) => { s.color = RAINBOW[i % RAINBOW.length]; document.getElementById(s.id).style.setProperty("--sec", s.color); });
  $("#toc").innerHTML = navSections.map(s => `<a href="#${s.id}" data-id="${s.id}"><i style="background:${s.color}"></i>${s.name}</a>`).join("");

  // scroll spy + topbar border
  const links = [...document.querySelectorAll("#toc a")];
  const obs = new IntersectionObserver(entries => {
    entries.forEach(en => { if (en.isIntersecting) links.forEach(a => a.classList.toggle("on", a.dataset.id === en.target.id)); });
  }, { rootMargin: "-30% 0px -60% 0px" });
  navSections.forEach(s => obs.observe(document.getElementById(s.id)));
  addEventListener("scroll", () => $(".topbar").classList.toggle("scrolled", scrollY > 4), { passive: true });
})();
