"use strict";

/**
 * TaskFlow — Task Management System
 * Vanilla JavaScript implementation using LocalStorage for persistence.
 */

const STORAGE_KEY = "taskflow_tasks_v1";

const PRIORITY_WEIGHT = {
  High: 3,
  Medium: 2,
  Low: 1
};

// Application State
let tasks = [];
let activeFilter = "all";
let searchQuery = "";
let activeSort = "newest";
let pendingDeleteId = null;
let toastTimeoutId = null;

// Cached DOM Elements
const dom = {
  totalTasksCount: document.getElementById("totalTasksCount"),
  pendingTasksCount: document.getElementById("pendingTasksCount"),
  completedTasksCount: document.getElementById("completedTasksCount"),
  highPriorityCount: document.getElementById("highPriorityCount"),
  completionRateText: document.getElementById("completionRateText"),
  completionProgressBar: document.getElementById("completionProgressBar"),
  completionProgressFill: document.getElementById("completionProgressFill"),

  searchInput: document.getElementById("searchInput"),
  clearSearchBtn: document.getElementById("clearSearchBtn"),
  sortSelect: document.getElementById("sortSelect"),
  filterButtons: document.querySelectorAll(".filter-btn"),
  navLinks: document.querySelectorAll(".nav-link"),
  statCards: document.querySelectorAll(".stat-card"),

  taskList: document.getElementById("taskList"),
  visibleTasksMeta: document.getElementById("visibleTasksMeta"),
  emptyState: document.getElementById("emptyState"),
  emptyStateTitle: document.getElementById("emptyStateTitle"),
  emptyStateMessage: document.getElementById("emptyStateMessage"),
  emptyResetBtn: document.getElementById("emptyResetBtn"),
  emptyAddBtn: document.getElementById("emptyAddBtn"),

  headerAddTaskBtn: document.getElementById("headerAddTaskBtn"),
  toolbarAddTaskBtn: document.getElementById("toolbarAddTaskBtn"),

  taskModal: document.getElementById("taskModal"),
  modalTitle: document.getElementById("modalTitle"),
  closeModalBtn: document.getElementById("closeModalBtn"),
  cancelModalBtn: document.getElementById("cancelModalBtn"),
  taskForm: document.getElementById("taskForm"),
  taskIdInput: document.getElementById("taskIdInput"),
  taskTitleInput: document.getElementById("taskTitleInput"),
  taskDescInput: document.getElementById("taskDescInput"),
  taskPriorityInput: document.getElementById("taskPriorityInput"),
  taskDueDateInput: document.getElementById("taskDueDateInput"),
  saveTaskBtn: document.getElementById("saveTaskBtn"),
  titleError: document.getElementById("titleError"),
  descError: document.getElementById("descError"),
  dueDateError: document.getElementById("dueDateError"),
  descCharCount: document.getElementById("descCharCount"),

  deleteModal: document.getElementById("deleteModal"),
  deleteTaskName: document.getElementById("deleteTaskName"),
  closeDeleteModalBtn: document.getElementById("closeDeleteModalBtn"),
  cancelDeleteBtn: document.getElementById("cancelDeleteBtn"),
  confirmDeleteBtn: document.getElementById("confirmDeleteBtn"),

  toast: document.getElementById("toast"),
  currentYear: document.getElementById("currentYear")
};

/* ==========================================================================
   LocalStorage Persistence
   ========================================================================== */

/**
 * Loads saved tasks from LocalStorage safely.
 * @returns {Array<Object>} Array of task objects.
 */
function loadTasksFromStorage() {
  try {
    const rawData = localStorage.getItem(STORAGE_KEY);
    if (!rawData) {
      return [];
    }
    const parsed = JSON.parse(rawData);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("Failed to read tasks from LocalStorage:", error);
    return [];
  }
}

/**
 * Saves the current tasks array to LocalStorage.
 */
function saveTasksToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (error) {
    console.error("Failed to save tasks to LocalStorage:", error);
    showToast("Unable to save changes to LocalStorage.");
  }
}

/* ==========================================================================
   Date & Formatting Helpers
   ========================================================================== */

/**
 * Returns today's local date formatted as YYYY-MM-DD.
 * @returns {string}
 */
function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into a local Date object at midnight.
 * @param {string} dateStr
 * @returns {Date|null}
 */
function parseLocalDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return null;
  }
  const [year, month, day] = dateStr.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

/**
 * Formats an ISO timestamp or YYYY-MM-DD string into a readable date.
 * @param {string} dateValue
 * @returns {string}
 */
function formatDisplayDate(dateValue) {
  if (!dateValue) {
    return "No date";
  }
  const dateObj = dateValue.includes("T")
    ? new Date(dateValue)
    : parseLocalDate(dateValue);

  if (!dateObj || Number.isNaN(dateObj.getTime())) {
    return dateValue;
  }

  return dateObj.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

/**
 * Checks whether a pending task's due date is earlier than today.
 * @param {Object} task
 * @returns {boolean}
 */
function isTaskOverdue(task) {
  if (task.status === "Completed" || !task.dueDate) {
    return false;
  }
  return task.dueDate < getTodayDateString();
}

/**
 * Generates a unique task ID.
 * @returns {string}
 */
function generateTaskId() {
  return `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/* ==========================================================================
   Task CRUD & Query Operations
   ========================================================================== */

/**
 * Creates a new task and persists it.
 * @param {Object} taskInput
 */
function addTask(taskInput) {
  const newTask = {
    id: generateTaskId(),
    title: taskInput.title,
    description: taskInput.description,
    priority: taskInput.priority,
    status: "Pending",
    dueDate: taskInput.dueDate,
    createdAt: new Date().toISOString()
  };

  tasks.unshift(newTask);
  saveTasksToStorage();
  renderApp();
  showToast("Task added successfully.");
}

/**
 * Updates an existing task by ID and persists changes.
 * @param {string} taskId
 * @param {Object} updates
 */
function updateTask(taskId, updates) {
  tasks = tasks.map((task) => {
    if (task.id === taskId) {
      return {
        ...task,
        title: updates.title,
        description: updates.description,
        priority: updates.priority,
        dueDate: updates.dueDate
      };
    }
    return task;
  });

  saveTasksToStorage();
  renderApp();
  showToast("Task updated successfully.");
}

/**
 * Toggles a task's status between Pending and Completed.
 * @param {string} taskId
 */
function toggleTaskStatus(taskId) {
  let updatedStatus = "";

  tasks = tasks.map((task) => {
    if (task.id === taskId) {
      updatedStatus = task.status === "Completed" ? "Pending" : "Completed";
      return {
        ...task,
        status: updatedStatus
      };
    }
    return task;
  });

  saveTasksToStorage();
  renderApp();
  showToast(`Task marked as ${updatedStatus.toLowerCase()}.`);
}

/**
 * Deletes a task by ID and persists changes.
 * @param {string} taskId
 */
function deleteTask(taskId) {
  tasks = tasks.filter((task) => task.id !== taskId);
  saveTasksToStorage();
  renderApp();
  showToast("Task deleted.");
}

/**
 * Filters and sorts tasks according to activeFilter, searchQuery, and activeSort.
 * @returns {Array<Object>}
 */
function getFilteredAndSortedTasks() {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    // Filter by status or priority
    if (activeFilter === "pending" && task.status !== "Pending") {
      return false;
    }
    if (activeFilter === "completed" && task.status !== "Completed") {
      return false;
    }
    if (activeFilter === "high" && task.priority !== "High") {
      return false;
    }
    if (activeFilter === "medium" && task.priority !== "Medium") {
      return false;
    }
    if (activeFilter === "low" && task.priority !== "Low") {
      return false;
    }

    // Filter by search query (title or description)
    if (normalizedQuery) {
      const titleMatch = (task.title || "").toLowerCase().includes(normalizedQuery);
      const descMatch = (task.description || "").toLowerCase().includes(normalizedQuery);
      return titleMatch || descMatch;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (activeSort === "dueDate") {
      return (a.dueDate || "").localeCompare(b.dueDate || "");
    }
    if (activeSort === "priority") {
      const diff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      return diff !== 0 ? diff : (a.dueDate || "").localeCompare(b.dueDate || "");
    }
    // Default: newest created first
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

/* ==========================================================================
   Dashboard & Task Rendering
   ========================================================================== */

/**
 * Updates dashboard statistics dynamically.
 */
function renderDashboardStats() {
  const total = tasks.length;
  const pending = tasks.filter((task) => task.status === "Pending").length;
  const completed = tasks.filter((task) => task.status === "Completed").length;
  const highPriority = tasks.filter((task) => task.priority === "High").length;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  dom.totalTasksCount.textContent = String(total);
  dom.pendingTasksCount.textContent = String(pending);
  dom.completedTasksCount.textContent = String(completed);
  dom.highPriorityCount.textContent = String(highPriority);

  dom.completionRateText.textContent = `${completionRate}%`;
  dom.completionProgressFill.style.width = `${completionRate}%`;
  dom.completionProgressBar.setAttribute("aria-valuenow", String(completionRate));
}

/**
 * Creates an SVG icon element safely without using innerHTML for user content.
 * @param {string} type
 * @returns {SVGElement}
 */
function createIcon(type) {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const pathsByType = {
    calendar: [
      '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>',
      '<line x1="16" y1="2" x2="16" y2="6"></line>',
      '<line x1="8" y1="2" x2="8" y2="6"></line>',
      '<line x1="3" y1="10" x2="21" y2="10"></line>'
    ],
    clock: [
      '<circle cx="12" cy="12" r="10"></circle>',
      '<polyline points="12 6 12 12 16 14"></polyline>'
    ],
    edit: [
      '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>',
      '<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>'
    ],
    trash: [
      '<polyline points="3 6 5 6 21 6"></polyline>',
      '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>'
    ]
  };

  svg.innerHTML = (pathsByType[type] || []).join("");
  return svg;
}

/**
 * Builds a single task card DOM element.
 * @param {Object} task
 * @returns {HTMLElement}
 */
function createTaskCardElement(task) {
  const isCompleted = task.status === "Completed";
  const overdue = isTaskOverdue(task);
  const priorityLower = task.priority.toLowerCase();

  const card = document.createElement("article");
  card.className = `task-card priority-${priorityLower}${isCompleted ? " is-completed" : ""}`;
  card.dataset.taskId = task.id;

  // Card Top Row: Checkbox, Title & Priority/Status Badges
  const cardTop = document.createElement("div");
  cardTop.className = "task-card-top";

  const checkWrap = document.createElement("div");
  checkWrap.className = "task-check-wrap";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "task-checkbox";
  checkbox.checked = isCompleted;
  checkbox.setAttribute(
    "aria-label",
    `Mark "${task.title}" as ${isCompleted ? "pending" : "completed"}`
  );
  checkbox.addEventListener("change", () => toggleTaskStatus(task.id));

  const titleEl = document.createElement("h3");
  titleEl.className = "task-title";
  titleEl.textContent = task.title;

  checkWrap.appendChild(checkbox);
  checkWrap.appendChild(titleEl);

  const badgesWrap = document.createElement("div");
  badgesWrap.className = "task-badges";

  const priorityBadge = document.createElement("span");
  priorityBadge.className = `badge badge-${priorityLower}`;
  priorityBadge.textContent = task.priority;

  const statusBadge = document.createElement("span");
  statusBadge.className = `badge ${isCompleted ? "badge-status-completed" : "badge-status-pending"}`;
  statusBadge.textContent = task.status;

  badgesWrap.appendChild(priorityBadge);
  badgesWrap.appendChild(statusBadge);

  cardTop.appendChild(checkWrap);
  cardTop.appendChild(badgesWrap);

  // Description
  const descEl = document.createElement("p");
  if (task.description) {
    descEl.className = "task-description";
    descEl.textContent = task.description;
  } else {
    descEl.className = "task-description is-empty";
    descEl.textContent = "No description provided.";
  }

  // Meta Footer: Dates & Action Buttons
  const metaRow = document.createElement("div");
  metaRow.className = "task-meta";

  const datesWrap = document.createElement("div");
  datesWrap.className = "meta-dates";

  const dueDateSpan = document.createElement("span");
  dueDateSpan.className = `meta-item${overdue ? " is-overdue" : ""}`;
  dueDateSpan.appendChild(createIcon("calendar"));
  const dueText = document.createElement("span");
  dueText.textContent = `Due: ${formatDisplayDate(task.dueDate)}${overdue ? " (Overdue)" : ""}`;
  dueDateSpan.appendChild(dueText);

  const createdSpan = document.createElement("span");
  createdSpan.className = "meta-item";
  createdSpan.appendChild(createIcon("clock"));
  const createdText = document.createElement("span");
  createdText.textContent = `Created: ${formatDisplayDate(task.createdAt)}`;
  createdSpan.appendChild(createdText);

  datesWrap.appendChild(dueDateSpan);
  datesWrap.appendChild(createdSpan);

  const actionsWrap = document.createElement("div");
  actionsWrap.className = "task-actions";

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.className = "action-btn status-btn";
  toggleBtn.textContent = isCompleted ? "Reopen" : "Complete";
  toggleBtn.addEventListener("click", () => toggleTaskStatus(task.id));

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "action-btn edit-btn";
  editBtn.setAttribute("aria-label", `Edit "${task.title}"`);
  editBtn.appendChild(createIcon("edit"));
  const editLabel = document.createElement("span");
  editLabel.textContent = "Edit";
  editBtn.appendChild(editLabel);
  editBtn.addEventListener("click", () => openEditModal(task.id));

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "action-btn delete-btn";
  deleteBtn.setAttribute("aria-label", `Delete "${task.title}"`);
  deleteBtn.appendChild(createIcon("trash"));
  const deleteLabel = document.createElement("span");
  deleteLabel.textContent = "Delete";
  deleteBtn.appendChild(deleteLabel);
  deleteBtn.addEventListener("click", () => openDeleteModal(task.id));

  actionsWrap.appendChild(toggleBtn);
  actionsWrap.appendChild(editBtn);
  actionsWrap.appendChild(deleteBtn);

  metaRow.appendChild(datesWrap);
  metaRow.appendChild(actionsWrap);

  card.appendChild(cardTop);
  card.appendChild(descEl);
  card.appendChild(metaRow);

  return card;
}

/**
 * Renders the task grid and empty/no-results state.
 */
function renderTaskList() {
  const visibleTasks = getFilteredAndSortedTasks();
  dom.taskList.innerHTML = "";

  const count = visibleTasks.length;
  dom.visibleTasksMeta.textContent = `${count} ${count === 1 ? "task" : "tasks"} shown`;

  if (count === 0) {
    dom.taskList.classList.add("hidden");
    dom.emptyState.classList.remove("hidden");

    const hasExistingTasks = tasks.length > 0;
    if (hasExistingTasks) {
      dom.emptyStateTitle.textContent = "No matching tasks found";
      dom.emptyStateMessage.textContent =
        "No tasks match your current search or filter selection. Try adjusting them or reset filters.";
      dom.emptyResetBtn.classList.remove("hidden");
      dom.emptyAddBtn.classList.add("hidden");
    } else {
      dom.emptyStateTitle.textContent = "No tasks yet";
      dom.emptyStateMessage.textContent =
        "Create your first task to start organizing your daily activities and priorities.";
      dom.emptyResetBtn.classList.add("hidden");
      dom.emptyAddBtn.classList.remove("hidden");
    }
    return;
  }

  dom.emptyState.classList.add("hidden");
  dom.taskList.classList.remove("hidden");

  const fragment = document.createDocumentFragment();
  visibleTasks.forEach((task) => {
    fragment.appendChild(createTaskCardElement(task));
  });
  dom.taskList.appendChild(fragment);
}

/**
 * Re-renders dashboard statistics and the task list.
 */
function renderApp() {
  renderDashboardStats();
  renderTaskList();
}

/* ==========================================================================
   Filter & Navigation Synchronization
   ========================================================================== */

/**
 * Sets the active filter and updates filter buttons and nav links.
 * @param {string} filterValue
 */
function setActiveFilter(filterValue) {
  activeFilter = filterValue;

  dom.filterButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.filter === filterValue);
  });

  dom.navLinks.forEach((link) => {
    const navTarget = link.dataset.nav;
    link.classList.toggle("active", navTarget === filterValue);
  });

  renderTaskList();
}

/**
 * Resets both search query and active filter to show all tasks.
 */
function resetFiltersAndSearch() {
  searchQuery = "";
  dom.searchInput.value = "";
  dom.clearSearchBtn.classList.add("hidden");
  setActiveFilter("all");
}

/* ==========================================================================
   Form Validation & Modal Management
   ========================================================================== */

/**
 * Clears all form validation errors.
 */
function clearFormErrors() {
  dom.titleError.textContent = "";
  dom.descError.textContent = "";
  dom.dueDateError.textContent = "";
  dom.taskTitleInput.classList.remove("is-invalid");
  dom.taskDueDateInput.classList.remove("is-invalid");
}

/**
 * Updates the character counter for the description textarea.
 */
function updateDescriptionCounter() {
  const length = dom.taskDescInput.value.length;
  dom.descCharCount.textContent = `${length} / 500`;
}

/**
 * Validates form fields and displays meaningful error messages.
 * @param {Object} values
 * @param {string|null} editingTaskId
 * @returns {boolean} True if valid, false otherwise.
 */
function validateTaskForm(values, editingTaskId) {
  clearFormErrors();
  let isValid = true;

  if (!values.title) {
    dom.titleError.textContent = "Please enter a task title.";
    dom.taskTitleInput.classList.add("is-invalid");
    isValid = false;
  } else if (values.title.length < 2) {
    dom.titleError.textContent = "Task title must be at least 2 characters long.";
    dom.taskTitleInput.classList.add("is-invalid");
    isValid = false;
  }

  if (!values.dueDate) {
    dom.dueDateError.textContent = "Please select a due date.";
    dom.taskDueDateInput.classList.add("is-invalid");
    isValid = false;
  } else {
    const parsedDate = parseLocalDate(values.dueDate);
    if (!parsedDate) {
      dom.dueDateError.textContent = "Please enter a valid due date.";
      dom.taskDueDateInput.classList.add("is-invalid");
      isValid = false;
    } else {
      const todayStr = getTodayDateString();
      const existingTask = editingTaskId
        ? tasks.find((item) => item.id === editingTaskId)
        : null;
      const isUnchangedExistingDate =
        existingTask && existingTask.dueDate === values.dueDate;

      if (!isUnchangedExistingDate && values.dueDate < todayStr) {
        dom.dueDateError.textContent = "Due date cannot be in the past.";
        dom.taskDueDateInput.classList.add("is-invalid");
        isValid = false;
      }
    }
  }

  return isValid;
}

/**
 * Opens the task modal in Create mode.
 */
function openCreateModal() {
  dom.taskForm.reset();
  dom.taskIdInput.value = "";
  dom.modalTitle.textContent = "Add New Task";
  dom.saveTaskBtn.textContent = "Add Task";
  dom.taskPriorityInput.value = "Medium";
  dom.taskDueDateInput.min = getTodayDateString();
  dom.taskDueDateInput.value = getTodayDateString();
  clearFormErrors();
  updateDescriptionCounter();

  dom.taskModal.classList.remove("hidden");
  dom.taskTitleInput.focus();
}

/**
 * Opens the task modal in Edit mode populated with the target task's data.
 * @param {string} taskId
 */
function openEditModal(taskId) {
  const targetTask = tasks.find((task) => task.id === taskId);
  if (!targetTask) {
    return;
  }

  dom.taskIdInput.value = targetTask.id;
  dom.taskTitleInput.value = targetTask.title;
  dom.taskDescInput.value = targetTask.description;
  dom.taskPriorityInput.value = targetTask.priority;
  dom.taskDueDateInput.removeAttribute("min");
  dom.taskDueDateInput.value = targetTask.dueDate;

  dom.modalTitle.textContent = "Edit Task";
  dom.saveTaskBtn.textContent = "Update Task";
  clearFormErrors();
  updateDescriptionCounter();

  dom.taskModal.classList.remove("hidden");
  dom.taskTitleInput.focus();
}

/**
 * Closes the add/edit task modal and resets errors.
 */
function closeTaskModal() {
  dom.taskModal.classList.add("hidden");
  dom.taskForm.reset();
  dom.taskIdInput.value = "";
  clearFormErrors();
}

/**
 * Opens the delete confirmation modal for a specific task.
 * @param {string} taskId
 */
function openDeleteModal(taskId) {
  const targetTask = tasks.find((task) => task.id === taskId);
  if (!targetTask) {
    return;
  }

  pendingDeleteId = taskId;
  dom.deleteTaskName.textContent = `"${targetTask.title}"`;
  dom.deleteModal.classList.remove("hidden");
  dom.confirmDeleteBtn.focus();
}

/**
 * Closes the delete confirmation modal.
 */
function closeDeleteModal() {
  pendingDeleteId = null;
  dom.deleteModal.classList.add("hidden");
}

/**
 * Displays a brief toast notification.
 * @param {string} message
 */
function showToast(message) {
  if (toastTimeoutId) {
    clearTimeout(toastTimeoutId);
  }
  dom.toast.textContent = message;
  dom.toast.classList.remove("hidden");

  toastTimeoutId = setTimeout(() => {
    dom.toast.classList.add("hidden");
  }, 2600);
}

/* ==========================================================================
   Event Listeners & Initialization
   ========================================================================== */

function handleFormSubmit(event) {
  event.preventDefault();

  const editingId = dom.taskIdInput.value.trim() || null;
  const formValues = {
    title: dom.taskTitleInput.value.trim(),
    description: dom.taskDescInput.value.trim(),
    priority: dom.taskPriorityInput.value,
    dueDate: dom.taskDueDateInput.value.trim()
  };

  if (!validateTaskForm(formValues, editingId)) {
    return;
  }

  if (editingId) {
    updateTask(editingId, formValues);
  } else {
    addTask(formValues);
  }

  closeTaskModal();
}

function registerEventListeners() {
  // Open Add Task Modal triggers
  dom.headerAddTaskBtn.addEventListener("click", openCreateModal);
  dom.toolbarAddTaskBtn.addEventListener("click", openCreateModal);
  dom.emptyAddBtn.addEventListener("click", openCreateModal);

  // Close Task Modal triggers
  dom.closeModalBtn.addEventListener("click", closeTaskModal);
  dom.cancelModalBtn.addEventListener("click", closeTaskModal);
  dom.taskModal.addEventListener("click", (event) => {
    if (event.target === dom.taskModal) {
      closeTaskModal();
    }
  });

  // Form submission & live field helpers
  dom.taskForm.addEventListener("submit", handleFormSubmit);
  dom.taskDescInput.addEventListener("input", updateDescriptionCounter);
  dom.taskTitleInput.addEventListener("input", () => {
    if (dom.titleError.textContent) {
      dom.titleError.textContent = "";
      dom.taskTitleInput.classList.remove("is-invalid");
    }
  });
  dom.taskDueDateInput.addEventListener("change", () => {
    if (dom.dueDateError.textContent) {
      dom.dueDateError.textContent = "";
      dom.taskDueDateInput.classList.remove("is-invalid");
    }
  });

  // Delete Modal triggers
  dom.closeDeleteModalBtn.addEventListener("click", closeDeleteModal);
  dom.cancelDeleteBtn.addEventListener("click", closeDeleteModal);
  dom.deleteModal.addEventListener("click", (event) => {
    if (event.target === dom.deleteModal) {
      closeDeleteModal();
    }
  });
  dom.confirmDeleteBtn.addEventListener("click", () => {
    if (pendingDeleteId) {
      deleteTask(pendingDeleteId);
    }
    closeDeleteModal();
  });

  // Escape key closes open modals
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!dom.taskModal.classList.contains("hidden")) {
        closeTaskModal();
      } else if (!dom.deleteModal.classList.contains("hidden")) {
        closeDeleteModal();
      }
    }
  });

  // Live search input
  dom.searchInput.addEventListener("input", (event) => {
    searchQuery = event.target.value;
    dom.clearSearchBtn.classList.toggle("hidden", searchQuery.length === 0);
    renderTaskList();
  });

  dom.clearSearchBtn.addEventListener("click", () => {
    searchQuery = "";
    dom.searchInput.value = "";
    dom.clearSearchBtn.classList.add("hidden");
    dom.searchInput.focus();
    renderTaskList();
  });

  // Sort selector
  dom.sortSelect.addEventListener("change", (event) => {
    activeSort = event.target.value;
    renderTaskList();
  });

  // Filter buttons
  dom.filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setActiveFilter(btn.dataset.filter);
    });
  });

  // Header navigation links
  dom.navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      const target = link.dataset.nav;
      if (target === "dashboard") {
        dom.navLinks.forEach((item) => item.classList.remove("active"));
        link.classList.add("active");
      } else {
        setActiveFilter(target);
      }
    });
  });

  // Dashboard stat cards act as quick filters
  dom.statCards.forEach((card) => {
    card.addEventListener("click", () => {
      const filter = card.dataset.statFilter;
      if (filter) {
        setActiveFilter(filter);
      }
    });
  });

  // Reset filters button in empty state
  dom.emptyResetBtn.addEventListener("click", resetFiltersAndSearch);
}

/**
 * Initializes the application on DOM ready.
 */
function initApp() {
  if (dom.currentYear) {
    dom.currentYear.textContent = String(new Date().getFullYear());
  }
  tasks = loadTasksFromStorage();
  registerEventListeners();
  renderApp();
}

document.addEventListener("DOMContentLoaded", initApp);
