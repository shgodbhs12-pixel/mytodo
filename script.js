// MyToDo 일정관리: 추가, 수정, 삭제, 완료, 달력, 검색과 필터, 자동 저장
// 동작 흐름: 사용자 행동 → 배열 변경 → saveTodos() → render()

const $ = (id) => document.getElementById(id);

const todoForm = $("todo-form");
const todoInput = $("todo-input");
const quickDate = $("quick-date");
const quickTime = $("quick-time");
const todoList = $("todo-list");
const todoCount = $("todo-count");
const emptyMessage = $("empty-message");
const statTotal = $("stat-total");
const statDone = $("stat-done");
const statActive = $("stat-active");
const todayLabel = $("today-label");
const listTitle = $("list-title");
const clearDoneBtn = $("clear-done");
const storageError = $("storage-error");
const calendarTitle = $("calendar-title");
const calendarGrid = $("calendar-grid");
const calendarBody = $("calendar-body");
const calendarToggle = $("calendar-toggle");
const searchInput = $("search-input");
const statusFilter = $("status-filter");
const categoryFilter = $("category-filter");
const scopeButtons = document.querySelectorAll("[data-scope]");
const undoBtn = $("undo-btn");
const editor = $("editor");
const editorForm = $("editor-form");
const editorTitle = $("editor-title");
const editorError = $("editor-error");
const editText = $("edit-text");
const editDate = $("edit-date");
const editTime = $("edit-time");
const editCategory = $("edit-category");
const editPriority = $("edit-priority");
const editMemo = $("edit-memo");
const themeToggle = $("theme-toggle");
const themeColorMeta = document.querySelector('meta[name="theme-color"]');

const THEME_KEY = "mytodo.theme";
const STORAGE_KEY = "mytodo.v1";
const CATEGORIES = { personal: "개인", work: "업무", study: "공부", etc: "기타" };
const PRIORITIES = { high: "높음", normal: "보통", low: "낮음" };
const PRIORITY_ORDER = { high: 0, normal: 1, low: 2 };
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

// ---------- 날짜 도우미 ----------
// 날짜는 "2026-12-30", 시간은 "09:30" 모양의 문자열로 다룹니다.

function pad(n) {
  return String(n).padStart(2, "0");
}

function toDateKey(date) {
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fromDateKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(2000, 0, 1);
  date.setFullYear(y, m - 1, d);
  return date;
}

function isValidDate(key) {
  return typeof key === "string" && /^\d{4}-\d{2}-\d{2}$/.test(key) && toDateKey(fromDateKey(key)) === key;
}

function isValidTime(time) {
  return typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

function todayKey() {
  return toDateKey(new Date());
}

// 예: "12월 30일 (수)". 올해가 아니면 연도도 붙입니다.
function formatDate(key) {
  const date = fromDateKey(key);
  const year = date.getFullYear() === new Date().getFullYear() ? "" : `${date.getFullYear()}년 `;
  return `${year}${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`;
}

// 예: "오후 2:30"
function formatTime(time) {
  const [h, m] = time.split(":").map(Number);
  return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${pad(m)}`;
}

// 아직 끝내지 않았는데 날짜나 시간이 지난 일정인지 확인합니다.
function isOverdue(todo) {
  if (todo.done || !todo.date) return false;
  const today = todayKey();
  if (todo.date !== today) return todo.date < today;
  if (!todo.time) return false;
  const now = new Date();
  return todo.time < `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

// ---------- 저장과 불러오기 ----------

// 시간 + 난수로 항목을 구분하는 고유값을 만듭니다.
function createId() {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

// 빠진 값이나 잘못된 값을 기본값으로 채웁니다.
function normalizeTodo(raw) {
  if (!raw || typeof raw.text !== "string" || !raw.text.trim()) return null;
  const date = isValidDate(raw.date) ? raw.date : "";
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : createId(),
    text: raw.text.trim().slice(0, 80),
    done: raw.done === true,
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    date,
    time: date && isValidTime(raw.time) ? raw.time : "",
    category: Object.hasOwn(CATEGORIES, raw.category) ? raw.category : "personal",
    priority: Object.hasOwn(PRIORITIES, raw.priority) ? raw.priority : "normal",
    memo: typeof raw.memo === "string" ? raw.memo.trim().slice(0, 300) : "",
  };
}

// 저장된 값이 없거나 깨졌으면 빈 목록으로 시작합니다.
function loadTodos() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(data) ? data.map(normalizeTodo).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function saveTodos() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
    storageError.hidden = true;
  } catch {
    storageError.hidden = false; // 저장에 실패해도 화면 동작은 계속합니다.
  }
}

// ---------- 상태(state) ----------

let todos = loadTodos();
let selectedDate = todayKey();
let viewMonth = fromDateKey(selectedDate); // 달력에 보이는 달
viewMonth.setDate(1);
let scope = "all"; // all: 전체, day: 선택한 날, overdue: 기한 지남
let newId = null; // 방금 추가한 항목에만 등장 효과를 줍니다.
let editingId = null;
let lastRemoved = [];
const leavingIds = new Set();

function commit() {
  saveTodos();
  render();
}

// ---------- 상단 알림 메시지 ----------
// 웹앱에서 동작이 일어날 때마다 화면 위쪽에 결과 메시지를 잠시 보여 줍니다.

const eventMessage = $("event-message");
const eventTitle = $("event-title");
let eventTimer = null;

function hideMessage() {
  clearTimeout(eventTimer);
  eventMessage.classList.remove("is-visible", "is-hiding");
  undoBtn.hidden = true;
  lastRemoved = [];
}

// canUndo가 참이면 되돌리기 버튼을 함께 보여 주고 조금 더 오래 띄웁니다.
function showMessage(message, canUndo = false) {
  hideMessage();
  eventTitle.textContent = message;
  undoBtn.hidden = !canUndo;

  // 연달아 띄워도 등장 효과가 다시 재생되게 합니다.
  void eventMessage.offsetWidth;
  eventMessage.classList.add("is-visible");

  eventTimer = setTimeout(() => {
    eventMessage.classList.add("is-hiding");
    eventTimer = setTimeout(hideMessage, 300);
  }, canUndo ? 5000 : 2500);
}

// 긴 제목은 줄이고 따옴표로 감쌉니다.
function quote(text) {
  return `"${text.length > 20 ? text.slice(0, 20) + "…" : text}"`;
}

function notifyAdded(text) {
  showMessage(`${quote(text)} 할 일이 추가되었습니다`);
}

// ---------- 추가, 수정, 삭제, 완료 ----------

// 새로 저장한 일정이 필터에 가려지면 그 일정이 보이도록 보기를 옮깁니다.
function revealTodo(todo) {
  if (todo.date) selectDate(todo.date);
  if (matchesFilters(todo)) return;
  if (scope !== "day" || !todo.date) scope = "all";
  if (!matchesFilters(todo)) {
    searchInput.value = "";
    notifiedQuery = "";
    statusFilter.value = "all";
    categoryFilter.value = "all";
  }
}

function addTodo(text, details = {}) {
  const todo = normalizeTodo({ ...details, id: createId(), text, done: false, createdAt: Date.now() });
  if (!todo) return false; // 빈 값이나 공백만 있으면 무시

  todos.unshift(todo);
  newId = todo.id;
  revealTodo(todo);
  commit();
  return true;
}

function updateTodo(id, changes) {
  const current = todos.find((todo) => todo.id === id);
  if (!current) return;
  const updated = normalizeTodo({ ...current, ...changes });
  if (!updated) return;

  todos = todos.map((todo) => (todo.id === id ? updated : todo));
  revealTodo(updated);
  commit();
}

function removeTodos(ids, message) {
  const removed = todos.filter((todo) => ids.includes(todo.id));
  ids.forEach((id) => leavingIds.delete(id));
  if (removed.length === 0) return;

  todos = todos.filter((todo) => !ids.includes(todo.id));
  commit();
  showMessage(message || `${quote(removed[0].text)} 할 일이 삭제되었습니다`, true);
  lastRemoved = removed;
}

function deleteTodo(id) {
  removeTodos([id]);
}

// 완료 여부를 뒤집습니다. 위치는 그대로 둡니다.
function toggleTodo(id) {
  todos = todos.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo));
  commit();
}

// 방금 삭제한 할 일을 되살립니다.
function undoRemove() {
  if (lastRemoved.length === 0) return;
  todos = [...lastRemoved, ...todos];
  commit();
  showMessage("삭제한 할 일을 되돌렸습니다");
}

// ---------- 필터와 정렬 ----------

function matchesFilters(todo) {
  if (scope === "day" && todo.date !== selectedDate) return false;
  if (scope === "overdue" && !isOverdue(todo)) return false;
  if (statusFilter.value === "active" && todo.done) return false;
  if (statusFilter.value === "done" && !todo.done) return false;
  if (categoryFilter.value !== "all" && todo.category !== categoryFilter.value) return false;

  const query = searchInput.value.trim().toLowerCase();
  return !query || `${todo.text} ${todo.memo}`.toLowerCase().includes(query);
}

// 날짜 → 시간(시간 없는 종일 일정 먼저) → 중요도 → 최근 추가 순으로 정렬합니다.
// 날짜가 없는 일정은 맨 뒤에 둡니다.
function compareTodos(a, b) {
  const dateA = a.date || "9999-99-99";
  const dateB = b.date || "9999-99-99";
  return (
    dateA.localeCompare(dateB) ||
    a.time.localeCompare(b.time) ||
    PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
    b.createdAt - a.createdAt
  );
}

// ---------- 달력 ----------

function selectDate(key) {
  selectedDate = key;
  viewMonth = fromDateKey(key);
  viewMonth.setDate(1);
  quickDate.value = key;
}

function moveMonth(step) {
  viewMonth.setMonth(viewMonth.getMonth() + step);
  renderCalendar();
}

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text; // 입력값이 코드로 실행되지 않도록 textContent 사용
  return el;
}

function createButton(className, text, label) {
  const btn = createEl("button", className, text);
  btn.type = "button";
  if (label) btn.setAttribute("aria-label", label);
  return btn;
}

function renderCalendar() {
  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const today = todayKey();
  calendarTitle.textContent = `${year}년 ${month + 1}월`;

  // 날짜별 일정 개수를 미리 셉니다.
  const counts = {};
  todos.forEach((todo) => {
    if (!todo.date) return;
    counts[todo.date] ??= { total: 0, active: 0 };
    counts[todo.date].total += 1;
    if (!todo.done) counts[todo.date].active += 1;
  });

  const focusedDate = calendarGrid.contains(document.activeElement)
    ? document.activeElement.dataset.date
    : null;

  const cells = [];
  for (let i = 0; i < viewMonth.getDay(); i++) cells.push(createEl("span"));

  const day = new Date(viewMonth);
  while (day.getMonth() === month) {
    const key = toDateKey(day);
    const count = counts[key];
    const isSelected = key === selectedDate && scope === "day";

    const cell = createButton(
      "day",
      String(day.getDate()),
      `${year}년 ${month + 1}월 ${day.getDate()}일${key === today ? ", 오늘" : ""}${count ? `, 일정 ${count.total}개` : ""}`
    );
    cell.dataset.date = key;
    cell.setAttribute("aria-pressed", String(isSelected));
    if (key === today) {
      cell.classList.add("is-today");
      cell.setAttribute("aria-current", "date");
    }
    if (isSelected) cell.classList.add("is-selected");
    if (count) {
      // 남은 일정이 있으면 진한 점, 모두 끝냈으면 흐린 점을 찍습니다.
      cell.append(createEl("span", count.active ? "dot" : "dot is-done"));
    }
    cells.push(cell);
    day.setDate(day.getDate() + 1);
  }

  calendarGrid.replaceChildren(...cells);
  if (focusedDate) calendarGrid.querySelector(`[data-date="${focusedDate}"]`)?.focus();
}

// ---------- 목록 그리기 ----------

function createTodoItem(todo) {
  const overdue = isOverdue(todo);
  const item = createEl("li", "todo-item");
  item.dataset.id = todo.id;
  item.classList.toggle("is-done", todo.done);
  item.classList.toggle("is-new", todo.id === newId);
  item.classList.toggle("is-leaving", leavingIds.has(todo.id));

  const checkBtn = createButton("check-btn", "", `${todo.text} ${todo.done ? "완료 해제" : "완료 표시"}`);

  const body = createEl("div", "todo-body");
  body.append(createEl("span", "todo-text", todo.text));

  const meta = createEl("div", "todo-meta");
  const when = [];
  if (todo.date && scope !== "day") when.push(todo.date === todayKey() ? "오늘" : formatDate(todo.date));
  if (todo.time) when.push(formatTime(todo.time));
  else if (todo.date) when.push("종일");
  else when.push("날짜 없음");
  meta.append(createEl("span", "todo-when", when.join(" · ")));
  meta.append(createEl("span", `tag tag-${todo.category}`, CATEGORIES[todo.category]));
  if (todo.priority !== "normal") {
    meta.append(createEl("span", `tag tag-${todo.priority}`, `중요도 ${PRIORITIES[todo.priority]}`));
  }
  if (overdue) meta.append(createEl("span", "tag tag-overdue", "기한 지남"));
  body.append(meta);

  if (todo.memo) body.append(createEl("p", "todo-memo", todo.memo));

  const actions = createEl("div", "todo-actions");
  actions.append(
    createButton("edit-btn", "수정", `${todo.text} 수정`),
    createButton("delete-btn", "삭제", `${todo.text} 삭제`)
  );

  item.append(checkBtn, body, actions);
  return item;
}

function focusInItem(id, selector) {
  const item = [...todoList.children].find((el) => el.dataset.id === id);
  item?.querySelector(selector)?.focus();
}

// 배열 내용을 화면에 그리고, 개수와 빈 상태를 갱신합니다.
function render() {
  const visible = todos.filter(matchesFilters).sort(compareTodos);
  todoList.replaceChildren(...visible.map(createTodoItem));
  newId = null;

  renderCalendar();
  scopeButtons.forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.scope === scope)));

  const titles = { all: "전체 일정", day: formatDate(selectedDate), overdue: "기한 지난 일정" };
  listTitle.textContent = `${titles[scope]} · ${visible.length}개`;
  clearDoneBtn.hidden = !visible.some((todo) => todo.done);

  // 전체, 완료, 진행중 숫자는 필터와 관계없이 모든 일정을 셉니다.
  const remaining = todos.filter((todo) => !todo.done).length;
  const isEmpty = todos.length === 0;
  statTotal.textContent = String(todos.length);
  statDone.textContent = String(todos.length - remaining);
  statActive.textContent = String(remaining);

  const today = todayKey();
  const todayLeft = todos.filter((todo) => todo.date === today && !todo.done).length;
  todayLabel.textContent = `${formatDate(today)} · 오늘 남은 일정 ${todayLeft}개`;

  todoList.hidden = visible.length === 0;
  // 검색이나 필터 결과가 없을 때만 안내 문구를 보여 줍니다.
  const hasFilter = searchInput.value.trim() || statusFilter.value !== "all" || categoryFilter.value !== "all";
  let notice = "";
  if (!isEmpty && visible.length === 0) {
    if (hasFilter) notice = "조건에 맞는 일정이 없어요";
    else if (scope === "overdue") notice = "기한이 지난 일정이 없어요";
  }
  emptyMessage.textContent = notice;
  emptyMessage.hidden = !notice;

  todoCount.hidden = isEmpty || remaining > 0;
  if (!isEmpty && remaining === 0) {
    todoCount.textContent = "모든 물결이 잔잔해졌어요";
  }
}

// ---------- 상세 입력 / 수정 창 ----------

function openEditor(todo) {
  editingId = todo ? todo.id : null;
  const data = todo || {
    text: todoInput.value,
    date: quickDate.value,
    time: quickTime.value,
    category: categoryFilter.value === "all" ? "personal" : categoryFilter.value,
    priority: "normal",
    memo: "",
  };

  editorTitle.textContent = todo ? "일정 수정" : "일정 추가";
  editText.value = data.text;
  editDate.value = data.date;
  editTime.value = data.time;
  editCategory.value = data.category;
  editPriority.value = data.priority;
  editMemo.value = data.memo;
  editorError.hidden = true;
  editor.showModal();
  editText.focus();
}

function showEditorError(message, field) {
  editorError.textContent = message;
  editorError.hidden = false;
  field.focus();
}

editorForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = {
    text: editText.value.trim(),
    date: editDate.value,
    time: editTime.value,
    category: editCategory.value,
    priority: editPriority.value,
    memo: editMemo.value,
  };

  if (!data.text) return showEditorError("제목을 입력해 주세요.", editText);
  if (data.time && !data.date) return showEditorError("시간을 정하려면 날짜도 골라 주세요.", editDate);

  const id = editingId;
  editor.close();
  if (id) {
    updateTodo(id, data);
    focusInItem(id, ".edit-btn");
    showMessage(`${quote(data.text)} 할 일이 수정되었습니다`);
  } else {
    addTodo(data.text, data);
    clearInput();
    notifyAdded(data.text);
  }
});

$("editor-cancel").addEventListener("click", () => editor.close());
$("detail-add").addEventListener("click", () => openEditor(null));

// ---------- 이벤트 연결 ----------

// 입력창과 시간을 비우고 커서를 유지합니다. 날짜는 이어서 쓸 수 있게 둡니다.
function clearInput() {
  todoInput.value = "";
  quickTime.value = "";
  todoInput.focus();
}

todoForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const time = quickTime.value;
  const text = todoInput.value.trim();
  const added = addTodo(text, {
    // 시간만 고르고 날짜를 비웠다면 선택한 날로 채웁니다.
    date: quickDate.value || (time ? selectedDate : ""),
    time,
    category: categoryFilter.value === "all" ? "personal" : categoryFilter.value,
  });
  clearInput();
  if (added) notifyAdded(text);
  else showMessage("할 일을 입력해 주세요");
});

// 한글 조합 중 Enter는 무시해서 항목이 두 번 추가되지 않게 합니다.
[todoInput, editText].forEach((input) => {
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.isComposing) event.preventDefault();
  });
});

todoList.addEventListener("click", (event) => {
  const item = event.target.closest(".todo-item");
  if (!item) return;
  const id = item.dataset.id;
  if (leavingIds.has(id)) return;

  const todo = todos.find((t) => t.id === id);
  if (!todo) return;

  if (event.target.closest(".check-btn")) {
    toggleTodo(id);
    focusInItem(id, ".check-btn");
    showMessage(`${quote(todo.text)} 할 일이 ${todo.done ? "완료 취소되었습니다" : "완료되었습니다"}`);
  } else if (event.target.closest(".edit-btn, .todo-body")) {
    openEditor(todo);
  } else if (event.target.closest(".delete-btn")) {
    leavingIds.add(id);
    item.classList.add("is-leaving");
    // 안개처럼 흐려진 뒤 제거합니다.
    window.setTimeout(() => {
      deleteTodo(id);
    }, 500);
  }
});

clearDoneBtn.addEventListener("click", () => {
  const ids = todos.filter((todo) => todo.done && matchesFilters(todo)).map((todo) => todo.id);
  removeTodos(ids, `완료한 할 일 ${ids.length}개가 삭제되었습니다`);
});

undoBtn.addEventListener("click", undoRemove);

calendarGrid.addEventListener("click", (event) => {
  const cell = event.target.closest(".day");
  if (!cell) return;
  selectDate(cell.dataset.date);
  scope = "day";
  render();
  showMessage(`${formatDate(selectedDate)} 일정을 표시합니다`);
});

function changeMonth(step) {
  moveMonth(step);
  showMessage(`${calendarTitle.textContent}로 이동했습니다`);
}

$("prev-month").addEventListener("click", () => changeMonth(-1));
$("next-month").addEventListener("click", () => changeMonth(1));
$("go-today").addEventListener("click", () => {
  selectDate(todayKey());
  scope = "day";
  render();
  showMessage("오늘 일정을 표시합니다");
});

calendarToggle.addEventListener("click", () => {
  const collapsed = !calendarBody.hidden;
  calendarBody.hidden = collapsed;
  calendarToggle.textContent = collapsed ? "펼치기" : "접기";
  calendarToggle.setAttribute("aria-expanded", String(!collapsed));
  showMessage(collapsed ? "달력을 접었습니다" : "달력을 펼쳤습니다");
});

scopeButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    scope = btn.dataset.scope;
    if (scope === "day") selectDate(selectedDate);
    render();
    showMessage(`"${btn.textContent}" 보기로 변경되었습니다`);
  });
});

// 목록은 입력하는 동안 바로 걸러지고, 메시지는 입력을 마친 뒤에만 띄웁니다.
searchInput.addEventListener("input", render);

let notifiedQuery = "";
function notifySearch() {
  const query = searchInput.value.trim();
  if (query === notifiedQuery) return; // 같은 검색어로 두 번 알리지 않습니다.
  notifiedQuery = query;
  showMessage(query ? `${quote(query)} 검색 결과가 ${todoList.children.length}개 있습니다` : "검색어가 지워졌습니다");
}

// Enter를 누르거나 검색창 밖으로 나가면 입력이 끝난 것으로 봅니다.
// keyup을 쓰면 한글 조합이 끝난 뒤의 글자까지 반영됩니다.
searchInput.addEventListener("keyup", (event) => {
  if (event.key === "Enter") notifySearch();
});
searchInput.addEventListener("change", notifySearch);
searchInput.addEventListener("blur", notifySearch);

[[statusFilter, "상태"], [categoryFilter, "분류"]].forEach(([select, label]) => {
  select.addEventListener("change", () => {
    render();
    showMessage(`${label} 필터가 "${select.selectedOptions[0].textContent}" 항목으로 변경되었습니다`);
  });
});

// 다른 탭에서 바꾼 내용도 반영합니다.
window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY || event.key === null) {
    todos = loadTodos();
    render();
    showMessage("다른 탭에서 바뀐 내용을 반영했습니다");
  }
});

// 창을 오래 열어 두어도 날짜와 기한 지남 표시가 맞도록 1분마다 확인합니다.
function clockSignature() {
  return todayKey() + "|" + todos.filter(isOverdue).map((todo) => todo.id).join(",");
}
let lastSignature = clockSignature();
window.setInterval(() => {
  const signature = clockSignature();
  if (signature !== lastSignature) {
    lastSignature = signature;
    render();
  }
}, 60000);

// ---------- 테마 ----------

// 현재 테마에 맞춰 버튼 글자와 상태 표시줄 색을 바꿉니다.
function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.setAttribute("data-theme", theme);
  themeToggle.textContent = isDark ? "라이트 모드" : "다크 모드";
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeToggle.setAttribute("aria-label", isDark ? "라이트 모드로 전환" : "다크 모드로 전환");
  if (themeColorMeta) {
    themeColorMeta.setAttribute("content", isDark ? "#1C2E30" : "#487B80");
  }
}

function toggleTheme() {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  applyTheme(next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // 저장에 실패해도 화면 전환은 계속합니다.
  }
  showMessage(next === "dark" ? "다크 모드로 변경되었습니다" : "라이트 모드로 변경되었습니다");
}

themeToggle.addEventListener("click", toggleTheme);

// ---------- 시작 ----------

applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
quickDate.value = selectedDate;
render();

// 데스크톱에서는 화면이 열리면 바로 입력할 수 있게 합니다.
if (window.matchMedia("(pointer: fine)").matches) {
  todoInput.focus({ preventScroll: true });
}
