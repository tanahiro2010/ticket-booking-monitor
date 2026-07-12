// ---------------------------------------------------------------
// 会場スクリーン用 席状況モニター
// ---------------------------------------------------------------
// 閲覧専用。予約 / 解除 / リセットなどの操作は一切行いません。
// ---------------------------------------------------------------

const DEFAULT_CONFIG = {
  apiBaseUrl: "http://localhost:8787",
  showParticipantId: false, // 予約者IDを画面に表示するか
  maxHistory: 10,
};

const config = Object.assign({}, DEFAULT_CONFIG, window.APP_CONFIG || {});

const state = {
  seats: [],
  layout: { rowLabels: [], seatsPerRow: 0 },
  summary: { total: 0, available: 0, reserved: 0, disabled: 0 },
  history: [],
  eventName: "Seat Monitor",
  updatedAt: null,
};

const dom = {
  eventName: document.getElementById("event-name"),
  currentTime: document.getElementById("current-time"),
  summaryTotal: document.getElementById("summary-total"),
  summaryAvailable: document.getElementById("summary-available"),
  summaryReserved: document.getElementById("summary-reserved"),
  summaryDisabled: document.getElementById("summary-disabled"),
  summaryRate: document.getElementById("summary-rate"),
  streamStatus: document.getElementById("stream-status"),
  streamDot: document.getElementById("stream-dot"),
  updatedAt: document.getElementById("updated-at"),
  historyList: document.getElementById("history-list"),
  seatGrid: document.getElementById("seat-grid"),
};

// ---------------------------------------------------------------
// API 呼び出し
// ---------------------------------------------------------------

function buildUrl(path) {
  const base = config.apiBaseUrl.replace(/\/$/, "");
  return base + path;
}

async function fetchSeats() {
  const res = await fetch(buildUrl("/api/seats"), {
    headers: { Accept: "application/json" },
  });
  const json = await res.json();
  if (!json.success) {
    throw new Error((json.error && json.error.message) || "Failed to load seats");
  }
  return json.data;
}

// ---------------------------------------------------------------
// 描画
// ---------------------------------------------------------------

function renderSummary() {
  dom.summaryTotal.textContent = state.summary.total;
  dom.summaryAvailable.textContent = state.summary.available;
  dom.summaryReserved.textContent = state.summary.reserved;
  dom.summaryDisabled.textContent = state.summary.disabled;
  const denom = state.summary.total - state.summary.disabled;
  const rate = denom > 0 ? Math.round((state.summary.reserved / denom) * 100) : 0;
  dom.summaryRate.textContent = rate + "%";
}

function renderSeats() {
  dom.seatGrid.innerHTML = "";
  const byRow = {};
  for (const seat of state.seats) {
    if (!byRow[seat.row]) byRow[seat.row] = [];
    byRow[seat.row].push(seat);
  }
  const rowOrder = state.layout.rowLabels.length
    ? state.layout.rowLabels
    : Object.keys(byRow).sort();

  for (const rowLabel of rowOrder) {
    const rowEl = document.createElement("div");
    rowEl.className = "seat-row";
    rowEl.setAttribute("role", "row");

    const label = document.createElement("span");
    label.className = "seat-row-label";
    label.textContent = rowLabel;
    label.setAttribute("aria-hidden", "true");
    rowEl.appendChild(label);

    const seatsInRow = (byRow[rowLabel] || []).slice().sort((a, b) => a.number - b.number);
    for (const seat of seatsInRow) {
      rowEl.appendChild(createSeatElement(seat));
    }
    dom.seatGrid.appendChild(rowEl);
  }
}

function createSeatElement(seat) {
  const el = document.createElement("div");
  el.className = "seat";
  el.dataset.seatId = seat.id;
  el.setAttribute("role", "gridcell");
  el.textContent = seat.id;

  let statusLabel = "空席";
  if (seat.status === "reserved") {
    el.classList.add("is-reserved");
    statusLabel = "予約済";
  } else if (seat.status === "disabled") {
    el.classList.add("is-disabled");
    statusLabel = "使用禁止";
  } else {
    el.classList.add("is-available");
  }
  el.setAttribute("aria-label", seat.id + " " + statusLabel);
  return el;
}

function flashSeat(seatId) {
  const seatEl = dom.seatGrid.querySelector('[data-seat-id="' + cssEscape(seatId) + '"]');
  if (!seatEl) return;
  seatEl.classList.add("is-flash");
  setTimeout(function () {
    seatEl.classList.remove("is-flash");
  }, 2500);
}

function cssEscape(value) {
  // モダンブラウザなら CSS.escape が使える。フォールバックとして \\ で置換。
  if (window.CSS && window.CSS.escape) return window.CSS.escape(value);
  return String(value).replace(/["\\]/g, "\\$&");
}

function renderHistory() {
  dom.historyList.innerHTML = "";
  for (const entry of state.history) {
    const li = document.createElement("li");
    li.className = "history-item";
    if (entry.type === "reservation.deleted") li.classList.add("deleted");

    const seatSpan = document.createElement("span");
    seatSpan.className = "seat-id";
    seatSpan.textContent = entry.seatId;

    const textSpan = document.createElement("span");
    textSpan.className = "text";
    let text = entry.type === "reservation.created" ? "が予約されました" : "が解除されました";
    if (config.showParticipantId && entry.participantId) {
      text = "[" + entry.participantId + "] " + text;
    }
    textSpan.textContent = text;

    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = sourceLabel(entry.source);

    const time = document.createElement("span");
    time.className = "time";
    time.textContent = formatTime(entry.at);

    li.appendChild(seatSpan);
    li.appendChild(textSpan);
    li.appendChild(badge);
    li.appendChild(time);
    dom.historyList.appendChild(li);
  }
}

function sourceLabel(source) {
  switch (source) {
    case "web": return "Web";
    case "webmcp": return "WebMCP";
    case "antigravity": return "Antigravity";
    case "admin": return "Admin";
    default: return "-";
  }
}

function formatTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch { return "-"; }
}

function renderUpdatedAt() {
  dom.updatedAt.textContent = state.updatedAt ? formatTime(state.updatedAt) : "-";
}

function setStreamStatus(status) {
  if (status === "open") {
    dom.streamStatus.textContent = "接続中";
    dom.streamDot.className = "dot is-ok";
  } else if (status === "closed") {
    dom.streamStatus.textContent = "切断";
    dom.streamDot.className = "dot is-error";
  } else {
    dom.streamStatus.textContent = "接続中...";
    dom.streamDot.className = "dot";
  }
}

// ---------------------------------------------------------------
// 状態更新
// ---------------------------------------------------------------

function updateSummaryLocal() {
  const s = { total: state.seats.length, available: 0, reserved: 0, disabled: 0 };
  for (const seat of state.seats) {
    if (seat.status === "available") s.available++;
    else if (seat.status === "reserved") s.reserved++;
    else if (seat.status === "disabled") s.disabled++;
  }
  state.summary = s;
}

async function refreshAll() {
  try {
    const data = await fetchSeats();
    state.seats = data.seats;
    state.summary = data.summary;
    state.layout = data.layout;
    state.eventName = data.eventName || state.eventName;
    state.updatedAt = data.updatedAt;
    if (data.eventName) {
      dom.eventName.textContent = data.eventName;
      document.title = data.eventName + " · Monitor";
    }
    renderSeats();
    renderSummary();
    renderUpdatedAt();
  } catch (err) {
    console.warn("failed to refresh seats", err);
  }
}

// ---------------------------------------------------------------
// SSE
// ---------------------------------------------------------------

let eventSource = null;

function connect() {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  setStreamStatus("connecting");
  const es = new EventSource(buildUrl("/api/events"));
  eventSource = es;

  es.addEventListener("connection.ready", function () {
    setStreamStatus("open");
  });

  es.addEventListener("seat.updated", function (ev) {
    try {
      const data = JSON.parse(ev.data);
      const idx = state.seats.findIndex(function (s) { return s.id === data.seatId; });
      if (idx >= 0) {
        const prev = state.seats[idx];
        state.seats[idx] = Object.assign({}, prev, {
          status: data.status,
          reservedBy: data.reservedBy || null,
          reservationSource: data.source || null,
          updatedAt: data.updatedAt || new Date().toISOString(),
        });
        if (data.status !== "reserved") {
          state.seats[idx].reservedBy = null;
          state.seats[idx].reservedAt = null;
        }
        state.updatedAt = data.updatedAt || new Date().toISOString();
        updateSummaryLocal();
        renderSeats();
        renderSummary();
        renderUpdatedAt();
        if (data.status === "reserved") {
          flashSeat(data.seatId);
        }
      }
    } catch (err) { console.warn("bad seat.updated", err); }
  });

  es.addEventListener("reservation.created", function (ev) {
    try {
      const data = JSON.parse(ev.data);
      addHistory({
        type: "reservation.created",
        seatId: data.seatId,
        participantId: data.participantId || null,
        source: data.source || "unknown",
        at: data.reservedAt || new Date().toISOString(),
      });
    } catch (err) { console.warn("bad reservation.created", err); }
  });

  es.addEventListener("reservation.deleted", function (ev) {
    try {
      const data = JSON.parse(ev.data);
      addHistory({
        type: "reservation.deleted",
        seatId: data.seatId,
        participantId: data.participantId || null,
        source: data.source || "unknown",
        at: new Date().toISOString(),
      });
    } catch (err) { console.warn("bad reservation.deleted", err); }
  });

  es.addEventListener("seats.reset", function () {
    state.history = [];
    renderHistory();
    refreshAll();
  });

  es.addEventListener("heartbeat", function () { /* keepalive */ });

  es.onerror = function () { setStreamStatus("closed"); };
  es.onopen = function () { setStreamStatus("open"); };
}

function addHistory(entry) {
  state.history.unshift(entry);
  if (state.history.length > config.maxHistory) {
    state.history.length = config.maxHistory;
  }
  renderHistory();
}

// ---------------------------------------------------------------
// 時計
// ---------------------------------------------------------------

function tickClock() {
  const now = new Date();
  dom.currentTime.textContent = now.toLocaleTimeString("ja-JP");
}

// ---------------------------------------------------------------
// 起動
// ---------------------------------------------------------------

async function boot() {
  tickClock();
  setInterval(tickClock, 1000);
  await refreshAll();
  connect();
}

boot();
