/**
 * Cliente HTTP unificado para hablar con la API Laravel.
 * - Base URL configurable vía VITE_API_URL (default: http://localhost:8000/api)
 * - Adjunta automáticamente el token Sanctum guardado en localStorage.
 * - Lanza errores con .status y .data para que las pantallas decidan.
 */

const DEFAULT_BASE = "http://localhost:8000/api";
const API_BASE = (import.meta.env?.VITE_API_URL || DEFAULT_BASE).replace(
  /\/$/,
  "",
);

const TOKEN_KEY = "access_token";
const USER_KEY = "userData";

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuth(token, user) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Extrae el primer mensaje útil de un error 422 de Laravel.
 */
export function extractValidationMessage(err) {
  if (!err) return "Error desconocido.";
  if (err.network) return "No se pudo conectar con el servidor. ¿Está corriendo el back?";
  const data = err.data;
  if (data?.errors && typeof data.errors === "object") {
    const first = Object.values(data.errors)[0];
    if (Array.isArray(first) && first.length) return first[0];
  }
  return data?.message || err.message || "Error en la solicitud.";
}

async function request(path, opts = {}) {
  const { method = "GET", body, auth = true, headers = {} } = opts;
  const finalHeaders = {
    Accept: "application/json",
    ...headers,
  };
  if (body !== undefined) finalHeaders["Content-Type"] = "application/json";
  if (auth) {
    const token = getToken();
    if (token) finalHeaders["Authorization"] = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: finalHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    const err = new Error("No se pudo conectar con el servidor.");
    err.cause = e;
    err.network = true;
    throw err;
  }

  if (res.status === 204) return null;

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const err = new Error(data?.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    if (res.status === 401) {
      // Token inválido/expirado: limpiamos y notificamos al router.
      // App.jsx tiene un listener que redirige a "/" y muestra un toast.
      clearAuth();
      try {
        window.dispatchEvent(new CustomEvent("auth:expired"));
      } catch {
        // entorno sin window (SSR/tests): ignorar
      }
    }
    throw err;
  }
  return data;
}

export const api = {
  base: API_BASE,
  get: (path) => request(path, { method: "GET" }),
  post: (path, body) => request(path, { method: "POST", body }),
  put: (path, body) => request(path, { method: "PUT", body }),
  del: (path) => request(path, { method: "DELETE" }),
  login: (username, password) =>
    request("/login", {
      method: "POST",
      body: { username, password },
      auth: false,
    }),
  logout: () => request("/auth/logout", { method: "POST" }),
  me: () => request("/auth/me", { method: "GET" }),
};
