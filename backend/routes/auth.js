
const express = require("express");
const crypto = require("node:crypto");
const database = require("../database");

const router = express.Router();

const COOKIE_NAME = "eduplanner_session";
const SESSION_DAYS = 7;

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function createPasswordHash(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function verifyPassword(password, storedPassword) {
  const [salt, savedHash] = storedPassword.split(":");

  if (!salt || !savedHash) {
    return false;
  }

  const passwordHash = createPasswordHash(password, salt);

  const savedBuffer = Buffer.from(savedHash, "hex");
  const passwordBuffer = Buffer.from(passwordHash, "hex");

  return (
    savedBuffer.length === passwordBuffer.length &&
    crypto.timingSafeEqual(savedBuffer, passwordBuffer)
  );
}

function setSessionCookie(response, token) {
  response.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000
  });
}

function createSession(userId, response) {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);

  const expiresAt = new Date(
    Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  database.prepare(`
    INSERT INTO sessions (user_id, token_hash, expires_at)
    VALUES (?, ?, ?)
  `).run(userId, tokenHash, expiresAt);

  setSessionCookie(response, token);
}

function requireAuth(request, response, next) {
  try {
    const token = request.cookies?.[COOKIE_NAME];

    if (!token) {
      return response.status(401).json({
        error: "Необходимо войти в аккаунт."
      });
    }

    const session = database.prepare(`
      SELECT users.id, users.username, sessions.expires_at, sessions.token_hash
      FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ?
    `).get(hashToken(token));

    if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
      if (session) {
        database.prepare("DELETE FROM sessions WHERE token_hash = ?")
          .run(session.token_hash);
      }

      response.clearCookie(COOKIE_NAME, { path: "/" });

      return response.status(401).json({
        error: "Сессия истекла. Войдите снова."
      });
    }

    request.user = {
      id: session.id,
      username: session.username
    };

    next();
  } catch (error) {
    console.error("Ошибка проверки авторизации:", error);

    response.status(500).json({
      error: "Ошибка проверки аккаунта."
    });
  }
}

router.post("/register", (request, response) => {
  const username = typeof request.body.username === "string"
    ? request.body.username.trim()
    : "";

  const password = typeof request.body.password === "string"
    ? request.body.password
    : "";

  if (username.length < 3 || username.length > 30) {
    return response.status(400).json({
      error: "Логин должен содержать от 3 до 30 символов."
    });
  }

  if (!/^[a-zA-Zа-яА-ЯёЁ0-9_-]+$/.test(username)) {
    return response.status(400).json({
      error: "Логин может содержать только буквы, цифры, дефис и подчёркивание."
    });
  }

  if (password.length < 8) {
    return response.status(400).json({
      error: "Пароль должен содержать минимум 8 символов."
    });
  }

  try {
    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = createPasswordHash(password, salt);
    const storedHash = `${salt}:${passwordHash}`;

    const result = database.prepare(`
      INSERT INTO users (username, password_hash)
      VALUES (?, ?)
    `).run(username, storedHash);

    createSession(result.lastInsertRowid, response);

    return response.status(201).json({
      message: "Регистрация прошла успешно.",
      user: {
        id: result.lastInsertRowid,
        username
      }
    });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return response.status(409).json({
        error: "Такой логин уже занят."
      });
    }

    console.error("Ошибка регистрации:", error);

    return response.status(500).json({
      error: "Не удалось зарегистрироваться."
    });
  }
});

router.post("/login", (request, response) => {
  const username = typeof request.body.username === "string"
    ? request.body.username.trim()
    : "";

  const password = typeof request.body.password === "string"
    ? request.body.password
    : "";

  try {
    const user = database.prepare(`
      SELECT id, username, password_hash
      FROM users
      WHERE username = ?
    `).get(username);

    if (!user || !verifyPassword(password, user.password_hash)) {
      return response.status(401).json({
        error: "Неверный логин или пароль."
      });
    }

    createSession(user.id, response);

    return response.json({
      message: "Вход выполнен.",
      user: {
        id: user.id,
        username: user.username
      }
    });
  } catch (error) {
    console.error("Ошибка входа:", error);

    return response.status(500).json({
      error: "Не удалось войти."
    });
  }
});

// Смена пароля
router.post("/change-password", requireAuth, (request, response) => {
  const currentPassword = typeof request.body.currentPassword === "string"
    ? request.body.currentPassword
    : "";

  const newPassword = typeof request.body.newPassword === "string"
    ? request.body.newPassword
    : "";

  if (!currentPassword || !newPassword) {
    return response.status(400).json({
      error: "Заполните оба поля пароля."
    });
  }

  if (newPassword.length < 8) {
    return response.status(400).json({
      error: "Новый пароль должен содержать минимум 8 символов."
    });
  }

  if (currentPassword === newPassword) {
    return response.status(400).json({
      error: "Новый пароль должен отличаться от старого."
    });
  }

  try {
    const user = database.prepare(`
      SELECT id, password_hash
      FROM users
      WHERE id = ?
    `).get(request.user.id);

    if (!user || !verifyPassword(currentPassword, user.password_hash)) {
      return response.status(401).json({
        error: "Старый пароль введён неправильно."
      });
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = createPasswordHash(newPassword, salt);
    const storedHash = `${salt}:${passwordHash}`;

    const updatePassword = database.transaction(() => {
      database.prepare(`
        UPDATE users
        SET password_hash = ?
        WHERE id = ?
      `).run(storedHash, user.id);

      database.prepare(`
        DELETE FROM sessions
        WHERE user_id = ?
      `).run(user.id);
    });

    updatePassword();

    // Создаём новую сессию для текущего устройства.
    createSession(user.id, response);

    return response.json({
      message: "Пароль успешно изменён."
    });
  } catch (error) {
    console.error("Ошибка смены пароля:", error);

    return response.status(500).json({
      error: "Не удалось изменить пароль."
    });
  }
});

router.get("/me", requireAuth, (request, response) => {
  response.json({ user: request.user });
});

router.post("/logout", (request, response) => {
  const token = request.cookies?.[COOKIE_NAME];

  if (token) {
    database.prepare("DELETE FROM sessions WHERE token_hash = ?")
      .run(hashToken(token));
  }

  response.clearCookie(COOKIE_NAME, { path: "/" });

  response.json({
    message: "Вы вышли из аккаунта."
  });
});

module.exports = { router, requireAuth };
