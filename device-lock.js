// Optional 4-digit app PIN and "Clear this device" for shared ward phones.
// Load this as a normal (not deferred) script in <head> so content stays hidden until the PIN is entered.
// The PIN is a privacy screen against casual access. It does not encrypt the data stored in the browser.
(() => {
  "use strict";
  const pinKey = "surgery-app-pin-v1";
  const unlockedKey = "surgery-app-unlocked";
  const hiddenAtKey = "surgery-app-hidden-at";
  const failuresKey = "surgery-app-pin-failures";
  const relockMinutes = 10;
  const databases = ["surgery-orders-personal", "surgery-orders-demo", "firebaseLocalStorageDb"];
  const root = document.documentElement;

  const savedPin = () => {
    try { return JSON.parse(localStorage.getItem(pinKey) || "null"); }
    catch { return null; }
  };
  const hasPin = () => Boolean(savedPin()?.hash);
  async function digest(salt, pin) {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ":" + pin));
    return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  async function setPin(pin) {
    if (!/^\d{4}$/.test(pin)) throw new Error("PIN must be 4 digits.");
    const salt = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(pinKey, JSON.stringify({salt, hash:await digest(salt, pin)}));
    sessionStorage.setItem(unlockedKey, "1");
  }
  async function checkPin(pin) {
    const saved = savedPin();
    return Boolean(saved) && await digest(saved.salt, pin) === saved.hash;
  }
  function removePin() { localStorage.removeItem(pinKey); }

  function deleteDatabase(name) {
    return new Promise(resolve => {
      try {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = request.onerror = () => resolve();
        // Another tab still has it open. It is deleted once that tab closes.
        request.onblocked = () => setTimeout(resolve, 1500);
      } catch { resolve(); }
    });
  }
  // Wipes the ward board, every discharge draft, order photos, the PIN and any team-board sign-in.
  async function clearDevice() {
    for (const key of Object.keys(localStorage)) if (key.startsWith("surgery-")) localStorage.removeItem(key);
    sessionStorage.clear();
    await Promise.all(databases.map(deleteDatabase));
  }

  let lockScreen;
  function shouldLock() {
    if (!hasPin()) return false;
    if (sessionStorage.getItem(unlockedKey) !== "1") return true;
    const hiddenAt = Number(sessionStorage.getItem(hiddenAtKey) || 0);
    return Boolean(hiddenAt) && Date.now() - hiddenAt > relockMinutes * 60000;
  }
  function lock() {
    sessionStorage.removeItem(unlockedKey);
    root.classList.add("app-locked");
    if (document.body) showLockScreen();
    else document.addEventListener("DOMContentLoaded", showLockScreen, {once:true});
  }
  function unlock() {
    sessionStorage.setItem(unlockedKey, "1");
    sessionStorage.removeItem(hiddenAtKey);
    sessionStorage.removeItem(failuresKey);
    root.classList.remove("app-locked");
    lockScreen?.remove();
    lockScreen = undefined;
  }
  function showLockScreen() {
    if (lockScreen) return;
    lockScreen = document.createElement("div");
    lockScreen.id = "app-lock";
    lockScreen.innerHTML = '<form><h1>Surgery Ward Board</h1><label>Enter app PIN' +
      ' <input name="pin" type="password" inputmode="numeric" autocomplete="off" pattern="\\d{4}" maxlength="4" required></label>' +
      '<button>Unlock</button><p role="status"></p>' +
      '<button type="button" class="secondary" data-forgot>Forgot PIN? Clear this device</button></form>';
    const form = lockScreen.querySelector("form");
    const message = lockScreen.querySelector("[role=status]");
    form.onsubmit = async event => {
      event.preventDefault();
      const failures = Number(sessionStorage.getItem(failuresKey) || 0);
      const waitUntil = Number(sessionStorage.getItem(failuresKey + "-until") || 0);
      if (Date.now() < waitUntil) {
        message.textContent = "Too many wrong PINs. Try again in " + Math.ceil((waitUntil - Date.now()) / 1000) + " seconds.";
        return;
      }
      if (await checkPin(form.elements.pin.value)) { unlock(); return; }
      sessionStorage.setItem(failuresKey, String(failures + 1));
      if ((failures + 1) % 5 === 0) sessionStorage.setItem(failuresKey + "-until", String(Date.now() + 30000));
      form.reset();
      message.textContent = "Wrong PIN.";
    };
    lockScreen.querySelector("[data-forgot]").onclick = async () => {
      if (!confirm("Delete all ward board data, discharge drafts and photos on this device? This cannot be undone.")) return;
      await clearDevice();
      location.replace("./");
    };
    document.body.append(lockScreen);
    form.elements.pin.focus();
  }

  if (shouldLock()) lock();
  else if (hasPin()) sessionStorage.removeItem(hiddenAtKey);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (!root.classList.contains("app-locked")) sessionStorage.setItem(hiddenAtKey, String(Date.now()));
    } else if (shouldLock()) lock();
    else sessionStorage.removeItem(hiddenAtKey);
  });

  // Settings on the home page: set, change or remove the PIN, and clear the device.
  function bindSettings() {
    const area = document.getElementById("device-settings");
    if (!area) return;
    const status = document.getElementById("device-status");
    const pinForm = document.getElementById("pin-form");
    const removeButton = document.getElementById("remove-pin");
    const render = () => {
      document.getElementById("pin-state").textContent = hasPin()
        ? "An app PIN is set. It is asked for when the app opens and after 10 minutes in the background."
        : "No app PIN is set.";
      pinForm.querySelector("button").textContent = hasPin() ? "Change PIN" : "Set PIN";
      removeButton.hidden = !hasPin();
    };
    pinForm.onsubmit = async event => {
      event.preventDefault();
      const {pin, again} = Object.fromEntries(new FormData(pinForm));
      if (!/^\d{4}$/.test(pin)) { status.textContent = "Use exactly 4 digits."; return; }
      if (pin !== again) { status.textContent = "The two PINs do not match."; return; }
      try {
        await setPin(pin);
        pinForm.reset();
        status.textContent = "PIN saved on this device.";
      } catch { status.textContent = "Could not save the PIN. Open the app over https and try again."; }
      render();
    };
    removeButton.onclick = () => {
      if (!confirm("Remove the app PIN from this device?")) return;
      removePin();
      status.textContent = "PIN removed.";
      render();
    };
    document.getElementById("clear-device").onclick = async () => {
      if (!confirm("Delete the ward list, tasks, every discharge draft, order photos, the PIN and any team-board sign-in from this device? This cannot be undone.")) return;
      await clearDevice();
      location.replace("./");
    };
    render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindSettings, {once:true});
  else bindSettings();

  globalThis.DeviceLock = {hasPin, setPin, checkPin, removePin, clearDevice};
})();
