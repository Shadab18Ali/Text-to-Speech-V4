'use strict';
const VC_STORE = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(`vc3:${key}`)) ?? fallback; }
    catch { return fallback; }
  },
  set(key, value) { localStorage.setItem(`vc3:${key}`, JSON.stringify(value)); },
  remove(key) { localStorage.removeItem(`vc3:${key}`); }
};
