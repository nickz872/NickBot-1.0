"use client";

import { useEffect, useRef } from "react";

type WordElement = HTMLDivElement & {
  box?: { x: number; y: number; width: number; height: number };
  timer?: ReturnType<typeof setTimeout>;
};

const WORDS = [
  "Joy", "Hope", "Gratitude", "Kindness", "Optimism", "Wisdom", "Insight", "Curiosity", "Brilliance", "Clarity",
  "Humility", "Grace", "Patience", "Respect", "Power", "Strength", "Courage", "Resilience", "Empowerment", "Confidence",
  "Freedom", "Rise", "Love", "Peace", "Faith", "Trust", "Honor", "Unity", "Bliss", "Delight", "Harmony", "Compassion",
  "Generosity", "Warmth", "Sincerity", "Serenity", "Gentleness", "Modesty", "Empathy", "Honesty", "Integrity", "Loyalty",
  "Devotion", "Wonder", "Vision", "Genius", "Logic", "Reason", "Knowledge", "Learning", "Focus", "Creativity", "Ingenuity",
  "Imagination", "Discernment", "Awareness", "Intellect", "Mastery", "Valor", "Bravery", "Grit", "Might", "Drive", "Purpose",
  "Ambition", "Victory", "Triumph", "Momentum", "Energy", "Vitality", "Passion", "Spirit", "Boldness", "Leadership", "Dignity",
  "Agency", "Voice", "Thrive", "Bloom", "Shine", "Soar", "Inspire", "Believe", "Achieve", "Create", "Dream", "Grow", "Lead",
  "Uplift", "Radiance", "Abundance", "Possibility",
];

const METALS = [
  ["#ff00cc", "#ff9df0", "#6a00ff", "#00d4ff"],
  ["#ffc400", "#fff176", "#d96c00", "#ff3d00"],
  ["#00ffb3", "#8cffe4", "#00998f", "#0066ff"],
  ["#00b7ff", "#9ee8ff", "#3d1fff", "#c400ff"],
  ["#ff0048", "#ffa27a", "#b8004f", "#ff9500"],
  ["#5dff00", "#d4ff6b", "#00a82d", "#ffe600"],
];

const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];

export function MetallicWordsBackground() {
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const container: HTMLDivElement = stage;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const live = new Set<WordElement>();
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;

    function nextWord() {
      const used = new Set([...live].map((element) => element.textContent));
      const available = WORDS.filter((word) => !used.has(word));
      return pick(available.length ? available : WORDS);
    }

    function clearStage() {
      live.forEach((element) => {
        if (element.timer) clearTimeout(element.timer);
      });
      live.clear();
      container.replaceChildren();
    }

    function place(element: WordElement) {
      const text = element.firstElementChild as HTMLSpanElement | null;
      if (!text) return false;

      text.textContent = nextWord();
      const metal = pick(METALS);
      text.style.backgroundImage = `linear-gradient(105deg, ${metal[0]}, ${metal[1]} 12%, ${metal[2]} 27%, ${metal[3]} 45%, ${metal[1]} 58%, ${metal[2]} 75%, ${metal[0]})`;
      text.style.animationDuration = `${randomBetween(4, 9)}s`;

      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return false;
      const baseSize = Math.max(14, Math.min(width / 25, 30));

      for (let attempt = 0; attempt < 120; attempt += 1) {
        element.style.fontSize = `${baseSize * randomBetween(0.75, attempt < 60 ? 1.45 : 1)}px`;
        const elementWidth = element.offsetWidth;
        const elementHeight = element.offsetHeight;
        const x = randomBetween(8, Math.max(8, width - elementWidth - 8));
        const y = randomBetween(8, Math.max(8, height - elementHeight - 8));
        const overlaps = [...live].some((other) => {
          if (other === element || !other.box) return false;
          const box = other.box;
          return x < box.x + box.width + 10 && x + elementWidth + 10 > box.x &&
            y < box.y + box.height + 6 && y + elementHeight + 6 > box.y;
        });

        if (!overlaps) {
          element.style.left = `${x}px`;
          element.style.top = `${y}px`;
          element.box = { x, y, width: elementWidth, height: elementHeight };
          return true;
        }
      }

      element.box = undefined;
      return false;
    }

    function cycle(element: WordElement) {
      if (place(element)) {
        element.classList.add("is-on");
        element.timer = setTimeout(() => {
          element.classList.remove("is-on");
          element.timer = setTimeout(() => cycle(element), 1700 + randomBetween(0, 800));
        }, randomBetween(3000, 8000));
      } else {
        element.timer = setTimeout(() => cycle(element), 1000);
      }
    }

    function start() {
      clearStage();
      const count = Math.max(20, Math.min(70, Math.round(container.clientWidth * container.clientHeight / 10000)));

      for (let index = 0; index < count; index += 1) {
        const element = document.createElement("div") as WordElement;
        element.className = "nb-metallic-word";
        element.setAttribute("aria-hidden", "true");
        element.appendChild(document.createElement("span"));
        container.appendChild(element);
        live.add(element);

        if (reducedMotion.matches) {
          if (place(element)) element.classList.add("is-on");
        } else {
          element.timer = setTimeout(() => cycle(element), randomBetween(0, 3500));
        }
      }
    }

    const resizeObserver = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(start, 300);
    });
    resizeObserver.observe(container);
    start();

    return () => {
      resizeObserver.disconnect();
      if (resizeTimer) clearTimeout(resizeTimer);
      clearStage();
    };
  }, []);

  return <div ref={stageRef} className="nb-metallic-words-background" aria-hidden="true" />;
}
