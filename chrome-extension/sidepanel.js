// Read app URL from config.js (loaded before this script)
const APP_URL = CR_CONFIG.appUrl;

const frame        = document.getElementById("app-frame");
const loading      = document.getElementById("loading");
const errorState   = document.getElementById("error-state");
const loginOverlay = document.getElementById("login-overlay");
const errorAppUrl  = document.getElementById("error-app-url");
const loginEmail   = document.getElementById("login-email");
const loginPass    = document.getElementById("login-password");
const loginError   = document.getElementById("login-error");
const loginSubmit  = document.getElementById("login-submit");

errorAppUrl.textContent = APP_URL;

let loadTimeout = null;
let frameReady = false; // true only after the iframe has fully loaded the app

/* ── State helpers ──────────────────────────────────────────────────── */
function showLogin() {
  clearTimeout(loadTimeout);
  loading.style.display      = "none";
  errorState.style.display   = "none";
  frame.style.display        = "none";
  loginOverlay.style.display = "flex";
  loginEmail.focus();
}

function showLoading() {
  loginOverlay.style.display = "none";
  errorState.style.display   = "none";
  frame.style.display        = "none";
  loading.style.display      = "flex";
}

function showApp() {
  clearTimeout(loadTimeout);
  loading.style.display      = "none";
  errorState.style.display   = "none";
  loginOverlay.style.display = "none";
  frame.style.display        = "block";
}

function showError() {
  clearTimeout(loadTimeout);
  loading.style.display      = "none";
  frame.style.display        = "none";
  loginOverlay.style.display = "none";
  errorState.style.display   = "flex";
}

function startTimeout() {
  clearTimeout(loadTimeout);
  loadTimeout = setTimeout(showError, 8000);
}

/* ── Retry button ────────────────────────────────────────────────────── */
document.getElementById("retry-btn").addEventListener("click", () => {
  showLoading();
  loadApp();
});

/* ── Send the active-tab URL into the Next.js app via postMessage ─────── */
function sendUrl(url) {
  // Only postMessage once the iframe has loaded the app (not before)
  if (!url || !frameReady || !frame.contentWindow) return;
  try {
    frame.contentWindow.postMessage({ type: "CR_SET_URL", url }, APP_URL);
  } catch {
    // Ignore if frame isn't ready yet
  }
}

frame.addEventListener("load", () => {
  // Small delay to let React hydrate before posting the message
  setTimeout(() => {
    frameReady = true;
    showApp();
    chrome.storage.session.get("pendingUrl", ({ pendingUrl }) => {
      if (pendingUrl) sendUrl(pendingUrl);
    });
  }, 400);
});

frame.addEventListener("error", showError);

// Push updated URL when the user navigates to a different tab
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && changes.pendingUrl) {
    sendUrl(changes.pendingUrl.newValue);
  }
});

/* ── Auth via chrome.cookies (bypasses iframe third-party restrictions) ── */
// Chrome blocks Set-Cookie responses from cross-site iframes even with SameSite=None.
// Instead, the extension handles login itself: POSTs to /api/auth/login, receives the
// JWT as JSON, then sets it via chrome.cookies.set() which operates at the browser
// level and bypasses all cross-site restrictions.

async function hasSession() {
  return new Promise((resolve) => {
    chrome.cookies.get({ url: APP_URL, name: "cr_session" }, (cookie) => {
      resolve(!!cookie);
    });
  });
}

async function setSessionCookie(token) {
  return new Promise((resolve, reject) => {
    chrome.cookies.set(
      {
        url: APP_URL,
        name: "cr_session",
        value: token,
        secure: true,
        httpOnly: true,
        sameSite: "no_restriction", // SameSite=None — sent in cross-site iframe context
        path: "/",
        expirationDate: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
      },
      (cookie) => {
        if (chrome.runtime.lastError || !cookie) {
          reject(new Error(chrome.runtime.lastError?.message ?? "cookie not set"));
        } else {
          resolve(cookie);
        }
      }
    );
  });
}

/* ── Login form ─────────────────────────────────────────────────────── */
loginSubmit.addEventListener("click", doLogin);
loginPass.addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });

async function doLogin() {
  const email    = loginEmail.value.trim();
  const password = loginPass.value;
  if (!email || !password) return;

  loginError.style.display = "none";
  loginSubmit.disabled     = true;
  loginSubmit.textContent  = "Signing in…";

  try {
    const res = await fetch(APP_URL + "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      loginError.textContent   = "Incorrect email or password.";
      loginError.style.display = "block";
      loginSubmit.disabled     = false;
      loginSubmit.textContent  = "Sign In";
      loginPass.value = "";
      loginPass.focus();
      return;
    }

    const { token } = await res.json();
    await setSessionCookie(token);

    loginSubmit.disabled    = false;
    loginSubmit.textContent = "Sign In";
    loadApp();
  } catch {
    loginError.textContent   = "Connection error. Please try again.";
    loginError.style.display = "block";
    loginSubmit.disabled     = false;
    loginSubmit.textContent  = "Sign In";
  }
}

/* ── Boot ────────────────────────────────────────────────────────────── */
async function loadApp() {
  const loggedIn = await hasSession();
  if (!loggedIn) {
    showLogin();
    return;
  }
  frameReady = false;
  showLoading();
  frame.src = APP_URL + "?_=" + Date.now();
  startTimeout();
}

loadApp();
