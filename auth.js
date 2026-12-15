const registerForm = document.getElementById("registerForm");
const loginForm = document.getElementById("loginForm");


// REGISTRATION
if (registerForm) {

    registerForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const full_name = document.getElementById("full_name").value;
        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirmPassword").value;

        const message = document.getElementById("registerMessage");

        if (password !== confirmPassword) {
            message.textContent = "Passwords do not match.";
            return;
        }

        try {

            const response = await fetch("/register", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    full_name,
                    email,
                    password
                })
            });

            const data = await response.json();

            if (response.ok) {

                message.style.color = "green";
                message.textContent = data.message;

                setTimeout(() => {
                    window.location.href = "login.html";
                }, 1500);

            } else {

                message.style.color = "#9b4039";
                message.textContent = data.message;

            }

        } catch (error) {

            message.textContent = "Unable to connect to the server.";

        }

    });

}


// LOGIN
if (loginForm) {

    loginForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;
        const message = document.getElementById("loginMessage");

        try {

            const response = await fetch("/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email,
                    password
                })
            });

            const data = await response.json();

            if (response.ok) {

                window.location.href = "index.html";

            } else {

                message.textContent = data.message;

            }

        } catch (error) {

            message.textContent = "Unable to connect to the server.";

        }

    });

}