"use client";
import { useEffect } from "react";

// Registers public/sw.js once the page has loaded. Works on localhost
// over plain http in dev (browsers special-case localhost as a secure
// context for service workers) — in any other deployment this needs
// https, which `serviceWorker` support itself already requires.
export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch((err) => {
        console.error("Service worker registration failed", err);
      });
    };
    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
    }
  }, []);

  return null;
}
