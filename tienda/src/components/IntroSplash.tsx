"use client";

import { useEffect, useState } from "react";

const INTRO_STORAGE_KEY = "belicona_intro_seen_v1";

export function IntroSplash() {
  const [phase, setPhase] = useState<"hidden" | "entering" | "lifting">("hidden");

  useEffect(() => {
    try {
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (reduced || window.sessionStorage.getItem(INTRO_STORAGE_KEY) === "1") {
        return;
      }
      window.sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
    } catch {
      return;
    }

    setPhase("entering");

    const liftTimer = window.setTimeout(() => {
      setPhase("lifting");
    }, 1550);

    const hideTimer = window.setTimeout(() => {
      setPhase("hidden");
    }, 2150);

    return () => {
      window.clearTimeout(liftTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  function skipIntro() {
    if (phase === "entering") {
      setPhase("lifting");
      window.setTimeout(() => setPhase("hidden"), 520);
    }
  }

  if (phase === "hidden") return null;

  return (
    <div
      className={`intro-curtain ${phase === "lifting" ? "is-lifting" : ""}`}
      onClick={skipIntro}
      role="presentation"
      aria-label="Bienvenida Belicona — haz clic para continuar"
    >
      <div className="intro-aura" aria-hidden="true" />
      <div className="intro-center">
        <img
          src="/brand/abelito-emblema.webp"
          alt="Belicona"
          className="intro-emblem"
        />
        <p className="intro-tagline">Destilado 100% Agave Azul · Tienda Oficial</p>
      </div>
      <span className="intro-skip">Toca para entrar</span>
    </div>
  );
}
