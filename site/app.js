const state = {
  data: null,
  currentView: "overview",
  sector: "all",
  occupation: "all",
  search: "",
  financeOccupation: "all",
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(value);
}

function plural(value, noun) {
  return `${formatNumber(value)} ${noun}${value === 1 ? "" : "s"}`;
}

function signedScore(value) {
  const number = Number(value);
  if (number > 0) return `+${formatNumber(number)}`;
  return formatNumber(number);
}

function rubricDistributionRows(task) {
  return Object.entries(task.rubricScoreCounts || {})
    .map(([score, count]) => ({ score: Number(score), count: Number(count) }))
    .filter((row) => Number.isFinite(row.score) && Number.isFinite(row.count))
    .sort((a, b) => a.score - b.score);
}

function renderRubricDistribution(task, options = {}) {
  const rows = rubricDistributionRows(task);
  if (!rows.length) return "";

  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const max = Math.max(...rows.map((row) => row.count), 1);
  const compact = options.compact ?? false;
  const caption = options.caption ?? "Score to item count";

  return `
    <figure class="rubric-figure ${compact ? "compact" : ""}">
      <figcaption>${escapeHtml(caption)}</figcaption>
      <div class="rubric-bars">
        ${rows
          .map((row) => {
            const width = Math.max((row.count / max) * 100, 5);
            const share = Math.round((row.count / total) * 100);
            return `
              <div class="rubric-dist-row ${row.score < 0 ? "negative" : ""}" title="${signedScore(row.score)}: ${plural(row.count, "item")}">
                <span class="rubric-dist-score">${signedScore(row.score)}</span>
                <span class="rubric-dist-track" aria-hidden="true">
                  <span class="rubric-dist-fill" style="width:${width}%"></span>
                </span>
                <span class="rubric-dist-count">${formatNumber(row.count)}${compact ? "" : ` (${share}%)`}</span>
              </div>
            `;
          })
          .join("")}
      </div>
    </figure>
  `;
}

function fileName(path) {
  return String(path).split("/").pop();
}

function fileHref(path) {
  return encodeURI(`../${path}`);
}

function setView(view) {
  state.currentView = view;
  $$(".view-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  $$(".view-section").forEach((section) => {
    const active = section.id === `${view}-view`;
    section.classList.toggle("active", active);
    section.hidden = !active;
  });
}

function renderMetric(id, value) {
  $(id).textContent = formatNumber(value);
}

function renderBars(container, rows, options = {}) {
  const max = Math.max(...rows.map((row) => row.count), 1);
  const limit = options.limit ?? rows.length;
  const activeName = options.activeName;
  const colorFinance = options.colorFinance ?? false;

  container.innerHTML = rows
    .slice(0, limit)
    .map((row) => {
      const label = row.name ?? row.ext;
      const width = Math.max((row.count / max) * 100, 4);
      const isFinance = colorFinance && label === "Finance and Insurance";
      const title = `${label}: ${row.count}`;
      return `
        <div class="bar-row ${isFinance ? "finance" : ""}" title="${escapeHtml(title)}">
          <div class="bar-label">${escapeHtml(label)}</div>
          <div class="bar-track" aria-hidden="true">
            <div class="bar-fill" style="width:${width}%"></div>
          </div>
          <div class="bar-value">${activeName === "avgRubricScore" ? row.avgRubricScore : formatNumber(row.count)}</div>
        </div>
      `;
    })
    .join("");
}

function renderOccupationGrid() {
  const container = $("#occupation-grid");
  container.innerHTML = state.data.summaries.occupations
    .map((occupation) => {
      const isFinance = state.data.tasks.some(
        (task) =>
          task.occupation === occupation.name && task.sector === "Finance and Insurance",
      );
      return `
        <article class="occupation-item ${isFinance ? "finance" : ""}">
          <h3>${escapeHtml(occupation.name)}</h3>
          <p>
            ${plural(occupation.count, "task")} ·
            ${formatNumber(occupation.referenceFiles)} reference files ·
            ${formatNumber(occupation.deliverableFiles)} deliverables ·
            ${formatNumber(occupation.avgRubricScore)} average rubric points
          </p>
        </article>
      `;
    })
    .join("");
}

function renderFinanceStats() {
  const financeTasks = state.data.tasks.filter((task) => task.sector === "Finance and Insurance");
  const referenceFiles = financeTasks.reduce((sum, task) => sum + task.referenceCount, 0);
  const deliverables = financeTasks.reduce((sum, task) => sum + task.deliverableCount, 0);
  const avgRubric = Math.round(
    financeTasks.reduce((sum, task) => sum + task.rubricScore, 0) / financeTasks.length,
  );

  $("#finance-stats").innerHTML = [
    ["Tasks", financeTasks.length],
    ["Files", referenceFiles + deliverables],
    ["Avg rubric", avgRubric],
  ]
    .map(
      ([label, value]) => `
        <div class="stat-chip">
          <span>${escapeHtml(label)}</span>
          <strong>${formatNumber(value)}</strong>
        </div>
      `,
    )
    .join("");
}

function populateFilters() {
  const sectors = [...new Set(state.data.tasks.map((task) => task.sector))].sort();
  const occupations = [...new Set(state.data.tasks.map((task) => task.occupation))].sort();
  const financeOccupations = [
    ...new Set(
      state.data.tasks
        .filter((task) => task.sector === "Finance and Insurance")
        .map((task) => task.occupation),
    ),
  ].sort();

  $("#sector-filter").innerHTML =
    `<option value="all">All sectors</option>` +
    sectors.map((sector) => `<option value="${escapeHtml(sector)}">${escapeHtml(sector)}</option>`).join("");

  $("#occupation-filter").innerHTML =
    `<option value="all">All occupations</option>` +
    occupations
      .map((occupation) => `<option value="${escapeHtml(occupation)}">${escapeHtml(occupation)}</option>`)
      .join("");

  $("#finance-occupation-filter").innerHTML =
    `<option value="all">All finance occupations</option>` +
    financeOccupations
      .map((occupation) => `<option value="${escapeHtml(occupation)}">${escapeHtml(occupation)}</option>`)
      .join("");
}

function taskMatchesSearch(task, query) {
  if (!query) return true;
  const haystack = [
    task.taskId,
    task.sector,
    task.occupation,
    task.prompt,
    ...task.referenceFiles,
    ...task.deliverableFiles,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query.toLowerCase());
}

function filteredTasks() {
  return state.data.tasks.filter((task) => {
    if (state.sector !== "all" && task.sector !== state.sector) return false;
    if (state.occupation !== "all" && task.occupation !== state.occupation) return false;
    return taskMatchesSearch(task, state.search);
  });
}

function financeTasks() {
  return state.data.tasks.filter((task) => {
    if (task.sector !== "Finance and Insurance") return false;
    if (state.financeOccupation !== "all" && task.occupation !== state.financeOccupation) {
      return false;
    }
    return true;
  });
}

function renderTaskList(container, tasks) {
  if (!tasks.length) {
    container.innerHTML = `<div class="empty">No tasks match the current filters.</div>`;
    return;
  }

  container.innerHTML = tasks
    .map(
      (task) => `
        <article class="task-card ${task.sector === "Finance and Insurance" ? "finance" : ""}">
          <div>
            <div class="task-title">
              <h3>${escapeHtml(task.occupation)}</h3>
              <span class="pill">${escapeHtml(task.sector)}</span>
            </div>
            <p>${escapeHtml(task.promptPreview)}</p>
            <div class="task-meta">
              <span>${plural(task.referenceCount, "reference")}</span>
              <span>${plural(task.deliverableCount, "deliverable")}</span>
              <span>${plural(task.rubricItems, "rubric item")}</span>
              <span>${formatNumber(task.rubricScore)} rubric points</span>
            </div>
            ${renderRubricDistribution(task, { compact: true, caption: "Rubric weights" })}
          </div>
          <button class="open-task" type="button" data-task-id="${escapeHtml(task.taskId)}">Open</button>
        </article>
      `,
    )
    .join("");
}

function renderFiltersResult() {
  const tasks = filteredTasks();
  $("#result-line").textContent = `${plural(tasks.length, "task")} shown`;
  renderTaskList($("#task-list"), tasks);
}

function renderFinanceTasks() {
  renderTaskList($("#finance-tasks"), financeTasks());
}

function renderFiles(title, files) {
  if (!files.length) {
    return `
      <section class="dialog-section">
        <h3>${escapeHtml(title)}</h3>
        <p>No files listed.</p>
      </section>
    `;
  }
  return `
    <section class="dialog-section">
      <h3>${escapeHtml(title)}</h3>
      <ul class="file-list">
        ${files
          .map(
            (path) => `
              <li><a href="${fileHref(path)}" target="_blank" rel="noreferrer">${escapeHtml(fileName(path))}</a></li>
            `,
          )
          .join("")}
      </ul>
    </section>
  `;
}

function openTask(taskId) {
  const task = state.data.tasks.find((item) => item.taskId === taskId);
  if (!task) return;

  $("#dialog-content").innerHTML = `
    <div class="dialog-body">
      <section class="dialog-section">
        <p class="eyebrow">${escapeHtml(task.sector)}</p>
        <h2>${escapeHtml(task.occupation)}</h2>
        <div class="task-meta">
          <span>${escapeHtml(task.taskId)}</span>
          <span>${plural(task.referenceCount, "reference")}</span>
          <span>${plural(task.deliverableCount, "deliverable")}</span>
          <span>${formatNumber(task.rubricScore)} rubric points</span>
        </div>
      </section>
      <section class="dialog-section">
        <h3>Prompt</h3>
        <p class="prompt-text">${escapeHtml(task.prompt)}</p>
      </section>
      <div class="two-column">
        ${renderFiles("Reference files", task.referenceFiles)}
        ${renderFiles("Deliverable files", task.deliverableFiles)}
      </div>
      <section class="dialog-section">
        <h3>Rubric Weight Distribution</h3>
        ${renderRubricDistribution(task)}
      </section>
      <section class="dialog-section">
        <h3>Rubric Preview</h3>
        <ul class="rubric-list">
          ${task.rubricPreview
            .map(
              (item) => `
                <li>
                  <span class="rubric-score ${Number(item.score) < 0 ? "negative" : ""}">${signedScore(item.score)}</span>
                  ${escapeHtml(item.criterion)}
                </li>
              `,
            )
            .join("")}
        </ul>
      </section>
    </div>
  `;
  $("#task-dialog").showModal();
}

function bindEvents() {
  $$(".view-button").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });

  $("#sector-filter").addEventListener("change", (event) => {
    state.sector = event.target.value;
    state.occupation = "all";
    $("#occupation-filter").value = "all";
    renderFiltersResult();
  });

  $("#occupation-filter").addEventListener("change", (event) => {
    state.occupation = event.target.value;
    renderFiltersResult();
  });

  $("#search-input").addEventListener("input", (event) => {
    state.search = event.target.value.trim();
    renderFiltersResult();
  });

  $("#finance-occupation-filter").addEventListener("change", (event) => {
    state.financeOccupation = event.target.value;
    renderFinanceTasks();
  });

  document.body.addEventListener("click", (event) => {
    const button = event.target.closest("[data-task-id]");
    if (button) openTask(button.dataset.taskId);
  });
}

function renderAll() {
  renderMetric("#metric-tasks", state.data.meta.taskCount);
  renderMetric("#metric-sectors", state.data.meta.sectorCount);
  renderMetric("#metric-occupations", state.data.meta.occupationCount);
  renderMetric("#metric-finance", state.data.meta.financeTaskCount);

  $("#sector-total").textContent = plural(state.data.meta.sectorCount, "sector");
  renderBars($("#sector-chart"), state.data.summaries.sectors, { colorFinance: true });
  renderBars($("#file-chart"), state.data.summaries.fileExtensions, { limit: 10 });
  renderOccupationGrid();
  renderFinanceStats();
  renderBars($("#finance-occupation-chart"), state.data.summaries.financeOccupations, {
    colorFinance: true,
  });
  renderBars($("#finance-file-chart"), state.data.summaries.financeFileExtensions, { limit: 10 });
  populateFilters();
  renderFinanceTasks();
  renderFiltersResult();
}

async function init() {
  const response = await fetch("data/gdpval.json");
  state.data = await response.json();
  renderAll();
  bindEvents();
}

init().catch((error) => {
  document.body.innerHTML = `<main><div class="empty">Failed to load dataset: ${escapeHtml(error.message)}</div></main>`;
});
