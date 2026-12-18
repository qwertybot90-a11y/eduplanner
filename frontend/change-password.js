
const passwordForm = document.querySelector("#password-form");
const currentPasswordInput = document.querySelector("#current-password");
const newPasswordInput = document.querySelector("#new-password");
const confirmPasswordInput = document.querySelector("#confirm-password");
const statusElement = document.querySelector("#password-status");

passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const currentPassword = currentPasswordInput.value;
  const newPassword = newPasswordInput.value;
  const confirmPassword = confirmPasswordInput.value;

  if (newPassword !== confirmPassword) {
    statusElement.textContent = "Новые пароли не совпадают.";
    return;
  }

  if (newPassword.length < 8) {
    statusElement.textContent = "Пароль должен содержать минимум 8 символов.";
    return;
  }

  try {
    statusElement.textContent = "Изменяем пароль...";

    const response = await fetch("/api/auth/change-password", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        currentPassword,
        newPassword
      })
    });

    const result = await response.json();

    if (response.status === 401) {
      window.location.href = "/login.html";
      return;
    }

    if (!response.ok) {
      throw new Error(result.error || "Не удалось изменить пароль.");
    }

    statusElement.textContent = "Пароль успешно изменён!";

    passwordForm.reset();
  } catch (error) {
    statusElement.textContent = error.message;
  }
});
