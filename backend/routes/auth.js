
const express = require("express");
const crypto = require("node:crypto");
const database = require("../database");

const router = express.Router();

const COOKIE_NAME = "eduplanner_session";
const SESSION_DAYS = 7;

const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map();

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function createPasswordHash(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function getLoginKey(request, username) {
  return `${request.ip}:${username.toLowerCase()}`;
}

function isLoginBlocked(key) {
  const now = Date.now();
  const record = loginAttempts.get(key);

  if (!record) {
    return false;
  }

  if (record.blockedUntil && now < record.blockedUntil) {
    return true;
  }

  if (now - record.windowStartedAt >= LOGIN_WINDOW_MS) {
    loginAttempts.delete(key);
    return false;
  }

  return false;
}

function registerFailedLogin(key) {
  const now = Date.now();
  let record = loginAttempts.get(key);

  if (!record || now - record.windowStartedAt >= LOGIN_WINDOW_MS) {
    record = {
      count: 0,
      windowStartedAt: now,
      blockedUntil: null
    };
  }

  record.count += 1;

  if (record.count >= MAX_LOGIN_ATTEMPTS) {
    record.blockedUntil = now + LOGIN_WINDOW_MS;
  }

  loginAttempts.set(key, record);
}

function clearLoginAttempts(key) {
  loginAttempts.delete(key);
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

    const createUserAndSession = database.transaction(() => {
      const result = database.prepare(`
        INSERT INTO users (username, password_hash)
        VALUES (?, ?)
      `).run(username, storedHash);

      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = hashToken(token);

      const expiresAt = new Date(
        Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000
      ).toISOString();

      database.prepare(`
        INSERT INTO sessions (user_id, token_hash, expires_at)
        VALUES (?, ?, ?)
      `).run(result.lastInsertRowid, tokenHash, expiresAt);

      return {
        userId: result.lastInsertRowid,
        token
      };
    });

    const created = createUserAndSession();

    setSessionCookie(response, created.token);

    return response.status(201).json({
      message: "Регистрация прошла успешно.",
      user: {
        id: created.userId,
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

  const loginKey = getLoginKey(request, username);

  if (isLoginBlocked(loginKey)) {
    return response.status(429).json({
      error: "Слишком много попыток входа. Попробуйте через 15 минут."
    });
  }

  if (!username || !password) {
    return response.status(400).json({
      error: "Введите логин и пароль."
    });
  }

  try {
    const user = database.prepare(`
      SELECT id, username, password_hash
      FROM users
      WHERE username = ?
    `).get(username);

    if (!user) {
      registerFailedLogin(loginKey);

      return response.status(401).json({
        error: "Неверный логин или пароль."
      });
    }

    const [salt, savedHash] = user.password_hash.split(":");
    const passwordHash = createPasswordHash(password, salt);

    const savedBuffer = Buffer.from(savedHash, "hex");
    const passwordBuffer = Buffer.from(passwordHash, "hex");

    if (
      savedBuffer.length !== passwordBuffer.length ||
      !crypto.timingSafeEqual(savedBuffer, passwordBuffer)
    ) {
      registerFailedLogin(loginKey);

      return response.status(401).json({
        error: "Неверный логин или пароль."
      });
    }

    clearLoginAttempts(loginKey);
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

  response.json({ message: "Вы вышли из аккаунта." });
});

module.exports = { router, requireAuth };
