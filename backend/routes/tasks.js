
const express = require("express");
const database = require("../database");
const { requireAuth } = require("./auth");

const router = express.Router();

const taskColumns = `
  id,
  title,
  description,
  status,
  due_date AS dueDate,
  created_at AS createdAt
`;

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

router.use(requireAuth);

router.get("/", (request, response) => {
  try {
    const search = typeof request.query.search === "string"
      ? request.query.search.trim()
      : "";

    const tasks = database.prepare(`
      SELECT ${taskColumns}
      FROM tasks
      WHERE user_id = ?
        AND (title LIKE ? OR description LIKE ?)
      ORDER BY due_date IS NULL, due_date ASC, id ASC
    `).all(
      request.user.id,
      `%${search}%`,
      `%${search}%`
    );

    response.json(tasks);
  } catch (error) {
    console.error("Ошибка получения задач:", error);
    response.status(500).json({ error: "Не удалось получить задачи." });
  }
});

router.post("/", (request, response) => {
  const title = typeof request.body.title === "string"
    ? request.body.title.trim()
    : "";

  const description = typeof request.body.description === "string"
    ? request.body.description.trim()
    : "";

  const dueDate = request.body.dueDate;

  if (!title) {
    return response.status(400).json({ error: "Введите название задачи." });
  }

  if (dueDate && !isValidDate(dueDate)) {
    return response.status(400).json({ error: "Укажите правильную дату." });
  }

  try {
    const result = database.prepare(`
      INSERT INTO tasks (user_id, title, description, due_date)
      VALUES (?, ?, ?, ?)
    `).run(request.user.id, title, description, dueDate || null);

    const task = database.prepare(`
      SELECT ${taskColumns}
      FROM tasks
      WHERE id = ? AND user_id = ?
    `).get(result.lastInsertRowid, request.user.id);

    response.status(201).json({
      message: "Задача добавлена.",
      task
    });
  } catch (error) {
    console.error("Ошибка добавления задачи:", error);
    response.status(500).json({ error: "Не удалось сохранить задачу." });
  }
});

router.put("/:id", (request, response) => {
  const id = Number(request.params.id);
  const title = typeof request.body.title === "string"
    ? request.body.title.trim()
    : "";

  const description = typeof request.body.description === "string"
    ? request.body.description.trim()
    : "";

  const dueDate = request.body.dueDate;

  if (!Number.isInteger(id) || id < 1 || !title) {
    return response.status(400).json({ error: "Проверьте данные задачи." });
  }

  if (dueDate && !isValidDate(dueDate)) {
    return response.status(400).json({ error: "Укажите правильную дату." });
  }

  try {
    const result = database.prepare(`
      UPDATE tasks
      SET title = ?, description = ?, due_date = ?
      WHERE id = ? AND user_id = ?
    `).run(title, description, dueDate || null, id, request.user.id);

    if (!result.changes) {
      return response.status(404).json({ error: "Задача не найдена." });
    }

    const task = database.prepare(`
      SELECT ${taskColumns}
      FROM tasks
      WHERE id = ? AND user_id = ?
    `).get(id, request.user.id);

    response.json({ message: "Задача обновлена.", task });
  } catch (error) {
    console.error("Ошибка обновления задачи:", error);
    response.status(500).json({ error: "Не удалось обновить задачу." });
  }
});

// Изменение статуса задачи
router.patch("/:id/status", (request, response) => {
  const id = Number(request.params.id);
  const status = request.body.status;

  if (!Number.isInteger(id) || id < 1) {
    return response.status(400).json({ error: "Некорректный номер задачи." });
  }

  if (!["planned", "completed"].includes(status)) {
    return response.status(400).json({ error: "Некорректный статус задачи." });
  }

  try {
    const result = database.prepare(`
      UPDATE tasks
      SET status = ?
      WHERE id = ? AND user_id = ?
    `).run(status, id, request.user.id);

    if (!result.changes) {
      return response.status(404).json({ error: "Задача не найдена." });
    }

    const task = database.prepare(`
      SELECT ${taskColumns}
      FROM tasks
      WHERE id = ? AND user_id = ?
    `).get(id, request.user.id);

    response.json({
      message: status === "completed"
        ? "Задача отмечена как выполненная."
        : "Задача возвращена в список.",
      task
    });
  } catch (error) {
    console.error("Ошибка изменения статуса:", error);
    response.status(500).json({ error: "Не удалось изменить статус задачи." });
  }
});

router.delete("/:id", (request, response) => {
  const id = Number(request.params.id);

  if (!Number.isInteger(id) || id < 1) {
    return response.status(400).json({ error: "Некорректный номер задачи." });
  }

  try {
    const result = database.prepare(`
      DELETE FROM tasks
      WHERE id = ? AND user_id = ?
    `).run(id, request.user.id);

    if (!result.changes) {
      return response.status(404).json({ error: "Задача не найдена." });
    }

    response.json({ message: "Задача удалена." });
  } catch (error) {
    console.error("Ошибка удаления задачи:", error);
    response.status(500).json({ error: "Не удалось удалить задачу." });
  }
});

module.exports = router;
