
const path = require("node:path");
const express = require("express");
const cookieParser = require("cookie-parser");

const database = require("./database");
const tasksRouter = require("./routes/tasks");
const { router: authRouter, requireAuth } = require("./routes/auth");

const app = express();
const PORT = 3000;

app.disable("x-powered-by");

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use("/api/auth", authRouter);

app.get("/api/health", (request, response) => {
  try {
    database.prepare("SELECT 1").get();

    response.json({
      status: "ok",
      database: "connected"
    });
  } catch (error) {
    console.error("Ошибка проверки базы:", error);

    response.status(500).json({
      status: "error",
      database: "disconnected"
    });
  }
});

app.use("/api/tasks", tasksRouter);

const frontendDirectory = path.join(__dirname, "..", "frontend");

app.get("/", (request, response) => {
  response.redirect("/login.html");
});

app.get("/index.html", requireAuth, (request, response) => {
  response.sendFile(path.join(frontendDirectory, "index.html"));
});

app.use(express.static(frontendDirectory));

app.use((request, response) => {
  response.status(404).send("Not Found");
});

// Экспортируем приложение для автоматических тестов
module.exports = app;

// Запускаем сервер только при обычном запуске проекта
if (require.main === module) {
  app.listen(PORT, "127.0.0.1", () => {
    console.log(`EduPlanner запущен: http://127.0.0.1:${PORT}`);
  });
}
