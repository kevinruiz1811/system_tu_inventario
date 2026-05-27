/**
 * Exporta / importa el estado completo de la app desde localStorage.
 * Mientras la app no use backend, esta es la red de seguridad para
 * que el usuario no pierda los datos del navegador.
 */

export const BACKUP_KEYS = [
  "clientes_data",
  "ventas_credito_data",
  "productos_data",
  "reports_data",
  "users_data",
];

// Keys obsoletos que aún podemos importar desde backups antiguos:
const LEGACY_KEYS = ["stock_data"];

const VERSION = 1;

export function buildBackup() {
  const data = {};
  for (const key of BACKUP_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      data[key] = raw ? JSON.parse(raw) : [];
    } catch {
      data[key] = [];
    }
  }
  return {
    app: "TuInventario",
    version: VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function downloadBackup() {
  const payload = buildBackup();
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tuinventario_backup_${new Date()
    .toISOString()
    .slice(0, 19)
    .replace(/[:T]/g, "-")}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return payload;
}

/**
 * Restaura los datos desde un archivo JSON producido por downloadBackup().
 * Modos:
 *   - "replace": sobrescribe todo
 *   - "merge"  : concatena (deduplicando por id donde aplique)
 */
export function applyBackup(parsed, mode = "replace") {
  if (!parsed || typeof parsed !== "object" || !parsed.data) {
    throw new Error("Archivo inválido: no contiene 'data'.");
  }
  const stats = {};
  // Si el JSON viejo trae stock_data, lo restauramos también para que Products lo migre.
  for (const legacyKey of LEGACY_KEYS) {
    const incoming = Array.isArray(parsed.data[legacyKey]) ? parsed.data[legacyKey] : null;
    if (incoming && incoming.length > 0) {
      localStorage.setItem(legacyKey, JSON.stringify(incoming));
    }
  }
  for (const key of BACKUP_KEYS) {
    const incoming = Array.isArray(parsed.data[key]) ? parsed.data[key] : [];
    if (mode === "merge") {
      let current = [];
      try {
        const raw = localStorage.getItem(key);
        current = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(current)) current = [];
      } catch {
        current = [];
      }
      const byId = new Map();
      for (const row of current) {
        if (row && row.id != null) byId.set(String(row.id), row);
      }
      for (const row of incoming) {
        if (row && row.id != null) byId.set(String(row.id), row);
      }
      const merged = Array.from(byId.values());
      localStorage.setItem(key, JSON.stringify(merged));
      stats[key] = merged.length;
    } else {
      localStorage.setItem(key, JSON.stringify(incoming));
      stats[key] = incoming.length;
    }
  }
  return stats;
}

export function readFileAsJSON(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(JSON.parse(String(reader.result || "{}")));
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}
