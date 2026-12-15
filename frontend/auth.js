const loginForm = document.querySelector("#login-form");
const registerForm = document.querySelector("#register-form");
const message = document.querySelector("#message");

async function sendRequest(url, data) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    credentials: "same-origin",
    body: JSON.stringify(data)
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "Произошла ошибка.");
  }

  return result;
}

if (registerForm) {
  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const username = registerForm.username.value.trim();
    const password = registerForm.password.value;

    message.textContent = "Регистрация...";

    try {
      await sendRequest("/api/auth/register", {
        username,
        password
      });

      message.textContent = "Регистрация успешна! Открываем профиль...";

      window.location.href = "/index.html";
    } catch (error) {
      message.textContent = error.message;
    }
  });
}

if (loginForm) {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const username = loginForm.username.value.trim();
    const password = loginForm.password.value;

    message.textContent = "Выполняется вход...";

    try {
      await sendRequest("/api/auth/login", {
        username,
        password
      });

      message.textContent = "Вход выполнен!";

      window.location.href = "/index.html";
    } catch (error) {
      message.textContent = error.message;
    }
  });
}