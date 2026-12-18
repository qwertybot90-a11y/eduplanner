
const request = require("supertest");
const app = require("../backend/server");

const agent = request.agent(app);

const username = `testuser_${Date.now()}`;
const password = "TestPassword123";

let taskId;

describe("EduPlanner API", () => {
  test("Сервер и база данных работают", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
    expect(response.body.database).toBe("connected");
  });

  test("Без авторизации нельзя получить задачи", async () => {
    const response = await request(app).get("/api/tasks");

    expect(response.status).toBe(401);
  });

  test("Регистрация нового пользователя", async () => {
    const response = await agent
      .post("/api/auth/register")
      .send({ username, password });

    expect(response.status).toBe(201);
    expect(response.body.user.username).toBe(username);
  });

  test("Получение профиля пользователя", async () => {
    const response = await agent.get("/api/auth/me");

    expect(response.status).toBe(200);
    expect(response.body.user.username).toBe(username);
  });

  test("Добавление новой задачи", async () => {
    const response = await agent
      .post("/api/tasks")
      .send({
        title: "Автоматический тест",
        description: "Проверка добавления задачи",
        dueDate: "2026-12-25"
      });

    expect(response.status).toBe(201);
    expect(response.body.task.title).toBe("Автоматический тест");

    taskId = response.body.task.id;
  });

  test("Поиск задачи", async () => {
    const response = await agent
      .get("/api/tasks")
      .query({ search: "Автоматический тест" });

    expect(response.status).toBe(200);
    expect(response.body.length).toBe(1);
    expect(response.body[0].id).toBe(taskId);
  });

  test("Редактирование задачи", async () => {
    const response = await agent
      .put(`/api/tasks/${taskId}`)
      .send({
        title: "Изменённая тестовая задача",
        description: "Проверка редактирования",
        dueDate: "2026-12-28"
      });

    expect(response.status).toBe(200);
    expect(response.body.task.title).toBe(
      "Изменённая тестовая задача"
    );
  });

  test("Пустое название задачи вызывает ошибку", async () => {
    const response = await agent
      .post("/api/tasks")
      .send({ title: "   " });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Введите название задачи.");
  });

  test("Неправильная дата вызывает ошибку", async () => {
    const response = await agent
      .post("/api/tasks")
      .send({
        title: "Проверка даты",
        dueDate: "2026-99-99"
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Укажите правильную дату.");
  });

  test("Удаление задачи", async () => {
    const response = await agent.delete(`/api/tasks/${taskId}`);

    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Задача удалена.");
  });

  test("Выход из аккаунта", async () => {
    const response = await agent.post("/api/auth/logout");

    expect(response.status).toBe(200);

    const profileResponse = await agent.get("/api/auth/me");

    expect(profileResponse.status).toBe(401);
  });
});
