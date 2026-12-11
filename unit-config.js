// Zero-cost Hospital Unit Defaults & WhatsApp-shareable #unit= onboarding link.
// Stores ONLY non-PHI hospital metadata under surgery-unit-v1 (wiped by Clear this device).
(() => {
  "use strict";
  const storageKey = "surgery-unit-v1";
  const allowedFields = ["unit", "ward", "unitHead", "consultants", "regNo", "emergency", "followUp", "specialty"];

  function sanitizeUnit(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const field of allowedFields) {
      const value = String(raw[field] || "").trim().slice(0, 160);
      if (value) out[field] = value;
    }
    return out;
  }

  function loadUnit() {
    try { return sanitizeUnit(JSON.parse(localStorage.getItem(storageKey) || "{}")); }
    catch { return {}; }
  }

  function saveUnit(raw) {
    const clean = sanitizeUnit(raw);
    try { localStorage.setItem(storageKey, JSON.stringify(clean)); } catch {}
    if (clean.specialty && globalThis.WARD_SPECIALTIES) {
      globalThis.WARD_SPECIALTIES.setCurrentId(clean.specialty);
    }
    return clean;
  }

  function encodeUnitLink(raw, baseUrl = "") {
    const clean = sanitizeUnit(raw);
    const json = JSON.stringify(clean);
    const bytes = new TextEncoder().encode(json);
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    const token = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return baseUrl.replace(/#.*$/, "") + "#unit=" + token;
  }

  function decodeUnitHash(hash) {
    const match = String(hash || "").match(/#unit=([A-Za-z0-9_-]+)/);
    if (!match) return null;
    try {
      const padded = match[1].replace(/-/g, "+").replace(/_/g, "/") + "===".slice((match[1].length + 3) % 4);
      const binary = atob(padded);
      const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
      return sanitizeUnit(JSON.parse(new TextDecoder().decode(bytes)));
    } catch {
      return null;
    }
  }

  function applyUnitFromHash() {
    if (typeof location === "undefined") return null;
    const imported = decodeUnitHash(location.hash);
    if (!imported || !Object.keys(imported).length) return null;
    saveUnit(imported);
    try { history.replaceState(null, "", location.pathname + location.search); } catch {}
    return imported;
  }

  globalThis.UnitConfig = Object.freeze({
    allowedFields,
    sanitizeUnit,
    loadUnit,
    saveUnit,
    encodeUnitLink,
    decodeUnitHash,
    applyUnitFromHash
  });
})();
