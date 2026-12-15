
const taskForm = document.querySelector("#task-form");
const taskList = document.querySelector("#task-list");
const statusElement = document.querySelector("#status");
const welcomeMessage = document.querySelector("#welcome-message");
const logoutButton = document.querySelector("#logout-button");
const searchInput = document.querySelector("#task-search");
const taskCount = document.querySelector("#task-count");
const taskIdInput = document.querySelector("#task-id");
const formHeading = document.querySelector("#form-heading");
const submitButton = document.querySelector("#submit-button");
const cancelEditButton = document.querySelector("#cancel-edit");

let tasks = [];

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...options.headers
    }
  });

  const result = await response.json().catch(() => ({}));

  if (response.status === 401) {
    window.location.href = "/login.html";
    throw new Error("Необходимо войти в аккаунт.");
  }

  if (!response.ok) {
    throw new Error(result.error || "Произошла ошибка.");
  }

  return result;
}

async function checkUser() {
  const result = await requestJson("/api/auth/me");

  if (!result.user || typeof result.user.username !== "string") {
    throw new Error("Не удалось получить данные пользователя.");
  }

  welcomeMessage.textContent = `Добро пожаловать, ${result.user.username}!`;
}

function createTaskElement(task) {
  const item = document.createElement("li");
  item.className = "task-item";

  const content = document.createElement("div");

  const title = document.createElement("h3");
  title.textContent = task.title;

  const description = document.createElement("p");
  description.textContent = task.description || "Без описания";

  const date = document.createElement("p");
  date.textContent = task.dueDate
    ? `Срок выполнения: ${task.dueDate}`
    : "Дата не указана";

  const status = document.createElement("p");
  status.textContent = `Статус: ${task.status}`;

  content.append(title, description, date, status);

  const actions = document.createElement("div");
  actions.className = "task-actions";

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.textContent = "Изменить";
  editButton.addEventListener("click", () => editTask(task));

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.textContent = "Удалить";
  deleteButton.className = "delete-button";
  deleteButton.addEventListener("click", () => deleteTask(task.id));

  actions.append(editButton, deleteButton);
  item.append(content, actions);

  return item;
}

function renderTasks() {
  const search = searchInput.value.trim().toLowerCase();

  const filteredTasks = tasks.filter((task) =>
    `${task.title} ${task.description}`.toLowerCase().includes(search)
  );

  taskList.replaceChildren();

  if (filteredTasks.length === 0) {
    const emptyMessage = document.createElement("li");
    emptyMessage.textContent = search
      ? "По вашему запросу ничего не найдено."
      : "Пока задач нет. Добавьте первую задачу!";
    taskList.append(emptyMessage);
  } else {
    filteredTasks.forEach((task) => {
      taskList.append(createTaskElement(task));
    });
  }

  taskCount.textContent = `Найдено задач: ${filteredTasks.length}`;
}

async function loadTasks() {
  const result = await requestJson("/api/tasks");

  if (
    !Array.isArray(result) ||
    !result.every((task) =>
      task &&
      typeof task === "object" &&
      Number.isInteger(task.id) &&
      typeof task.title === "string"
    )
  ) {
    throw new Error("Сервер вернул некорректные данные задач.");
  }

  tasks = result;
  renderTasks();
}

function resetForm() {
  taskForm.reset();
  taskIdInput.value = "";
  formHeading.textContent = "Новая учебная задача";
  submitButton.textContent = "Добавить задачу";
  cancelEditButton.hidden = true;
}

function editTask(task) {
  taskIdInput.value = task.id;
  taskForm.elements.title.value = task.title;
  taskForm.elements.dueDate.value = task.dueDate || "";
  taskForm.elements.description.value = task.description || "";

  formHeading.textContent = "Редактирование задачи";
  submitButton.textContent = "Сохранить изменения";
  cancelEditButton.hidden = false;

  taskForm.scrollIntoView({ behavior: "smooth" });
}

async function deleteTask(id) {
  if (!confirm("Вы действительно хотите удалить эту задачу?")) {
    return;
  }

  try {
    const result = await requestJson(`/api/tasks/${id}`, {
      method: "DELETE"
    });

    statusElement.textContent = result.message;
    await loadTasks();
  } catch (error) {
    statusElement.textContent = error.message;
  }
}

taskForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const id = taskIdInput.value;

  const task = {
    title: taskForm.elements.title.value.trim(),
    dueDate: taskForm.elements.dueDate.value,
    description: taskForm.elements.description.value.trim()
  };

  try {
    const result = await requestJson(
      id ? `/api/tasks/${id}` : "/api/tasks",
      {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(task)
      }
    );

    statusElement.textContent = result.message;
    resetForm();
    await loadTasks();
  } catch (error) {
    statusElement.textContent = error.message;
  }
});

searchInput.addEventListener("input", renderTasks);

cancelEditButton.addEventListener("click", resetForm);

logoutButton.addEventListener("click", async () => {
  try {
    await requestJson("/api/auth/logout", {
      method: "POST"
    });

    window.location.href = "/login.html";
  } catch (error) {
    statusElement.textContent = error.message;
  }
});

async function startApp() {
  try {
    await checkUser();
    await loadTasks();
    statusElement.textContent = "Планировщик готов к работе.";
  } catch (error) {
    statusElement.textContent = error.message;
  }
}

startApp();
