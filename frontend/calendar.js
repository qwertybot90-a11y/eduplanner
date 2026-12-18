
const monthTitle = document.querySelector("#month-title");
const calendarGrid = document.querySelector("#calendar-grid");
const previousButton = document.querySelector("#prev-month");
const nextButton = document.querySelector("#next-month");
const todayButton = document.querySelector("#today-button");
const selectedDateTitle = document.querySelector("#selected-date");
const calendarTaskList = document.querySelector("#calendar-task-list");
const calendarStatus = document.querySelector("#calendar-status");

const today = new Date();

let currentDate = new Date(today.getFullYear(), today.getMonth(), 1);
let selectedDate = new Date(
  today.getFullYear(),
  today.getMonth(),
  today.getDate()
);

let tasks = [];

const monthNames = [
  "Январь", "Февраль", "Март", "Апрель",
  "Май", "Июнь", "Июль", "Август",
  "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"
];

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

async function loadTasks() {
  try {
    const response = await fetch("/api/tasks");

    if (response.status === 401) {
      window.location.href = "/login.html";
      return;
    }

    if (!response.ok) {
      throw new Error("Не удалось загрузить задачи.");
    }

    tasks = await response.json();
    renderCalendar();
    renderSelectedTasks();
  } catch (error) {
    calendarStatus.textContent = error.message;
  }
}

function renderCalendar() {
  monthTitle.textContent =
    `${monthNames[currentDate.getMonth()]} ${currentDate.getFullYear()}`;

  calendarGrid.replaceChildren();

  const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

  weekdays.forEach((day) => {
    const element = document.createElement("div");
    element.className = "calendar-weekday";
    element.textContent = day;
    calendarGrid.append(element);
  });

  const firstDay = new Date(
    currentDate.getFullYear(),
    currentDate.getMonth(),
    1
  );

  const startDay = (firstDay.getDay() + 6) % 7;

  const daysInMonth = new Date(
    currentDate.getFullYear(),
    currentDate.getMonth() + 1,
    0
  ).getDate();

  for (let i = 0; i < startDay; i++) {
    const emptyDay = document.createElement("div");
    emptyDay.className = "calendar-day empty";
    calendarGrid.append(emptyDay);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth(),
      day
    );

    const dateString = formatDate(date);

    const dayButton = document.createElement("button");
    dayButton.type = "button";
    dayButton.className = "calendar-day";
    dayButton.textContent = day;

    if (dateString === formatDate(today)) {
      dayButton.classList.add("today");
    }

    if (dateString === formatDate(selectedDate)) {
      dayButton.classList.add("selected");
    }

   if (tasks.some(
  (task) => task.dueDate === dateString && task.status !== "completed"
)) {
  dayButton.classList.add("has-tasks");
}

    dayButton.addEventListener("click", () => {
      selectedDate = date;
      renderCalendar();
      renderSelectedTasks();
    });

    calendarGrid.append(dayButton);
  }
}

function renderSelectedTasks() {
  const dateString = formatDate(selectedDate);

  selectedDateTitle.textContent =
    `Задачи на ${selectedDate.toLocaleDateString("ru-RU")}`;

  calendarTaskList.replaceChildren();

  const selectedTasks = tasks.filter(
  (task) => task.dueDate === dateString && task.status !== "completed"
);

  if (selectedTasks.length === 0) {
    const emptyMessage = document.createElement("li");
    emptyMessage.textContent = "На этот день задач нет.";
    calendarTaskList.append(emptyMessage);
    return;
  }

  selectedTasks.forEach((task) => {
    const item = document.createElement("li");

    const title = document.createElement("h3");
    title.textContent = task.title;

    const description = document.createElement("p");
    description.textContent = task.description || "Без описания";

    item.append(title, description);
    calendarTaskList.append(item);
  });
}

previousButton.addEventListener("click", () => {
  currentDate.setMonth(currentDate.getMonth() - 1);
  renderCalendar();
});

nextButton.addEventListener("click", () => {
  currentDate.setMonth(currentDate.getMonth() + 1);
  renderCalendar();
});

todayButton.addEventListener("click", () => {
  currentDate = new Date(today.getFullYear(), today.getMonth(), 1);
  selectedDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  renderCalendar();
  renderSelectedTasks();
});

loadTasks();
