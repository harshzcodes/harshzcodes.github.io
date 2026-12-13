// Page effects. Everything here is decoration: the content is readable without it.
const root = document.documentElement;
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
root.classList.add("js");
if (!reduce) root.classList.add("motion");

// Header border and scroll progress.
const header = document.querySelector(".site-header");
const bar = document.querySelector(".progress");
const timeline = document.querySelector(".timeline");
function onScroll() {
  const max = root.scrollHeight - innerHeight;
  header.classList.toggle("scrolled", scrollY > 8);
  bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  if (timeline) {
    const r = timeline.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * 0.6 - r.top) / r.height));
    timeline.style.setProperty("--fill", p.toFixed(3));
    timeline.querySelectorAll(":scope > li").forEach((li) => {
      li.classList.toggle("reached", li.getBoundingClientRect().top < innerHeight * 0.6);
    });
  }
}
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", onScroll);
onScroll();

// Nav link for the section in view.
const links = new Map([...document.querySelectorAll(".site-nav a")].map((a) => [a.hash.slice(1), a]));
const navObserver = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    links.forEach((a) => a.removeAttribute("aria-current"));
    links.get(e.target.id)?.setAttribute("aria-current", "true");
  }
}, { rootMargin: "-40% 0px -55% 0px" });
links.forEach((_, id) => { const s = document.getElementById(id); if (s) navObserver.observe(s); });

// Reveal: headings scan in, pipeline powers on, numbers count up, cards arrive in turn.
function countUp(el) {
  const m = /^(~?)(\d+)(.*)$/.exec(el.textContent.trim());
  if (!m) return;
  const [, pre, num, post] = m, end = +num, start = performance.now(), dur = 1100;
  const frame = (now) => {
    const k = Math.min(1, (now - start) / dur), eased = 1 - (1 - k) ** 3;
    el.textContent = `${pre}${Math.round(end * eased)}${post}`;
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
const revealObserver = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.classList.add("in");
    if (!reduce) e.target.querySelectorAll("[data-count]").forEach(countUp);
    revealObserver.unobserve(e.target);
  }
}, { threshold: 0.25 });
document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

// Name decode on load.
const name = document.querySelector("[data-decode]");
if (name && !reduce) {
  const glyphs = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789/<>#%&";
  const text = name.textContent;
  name.textContent = "";
  const chars = [...text].map((ch) => {
    if (ch === " ") { name.append(" "); return { ch }; }
    const s = document.createElement("span");
    s.textContent = ch;
    name.append(s);
    return { s, ch };
  });
  chars.forEach((c) => { if (c.s) c.s.style.width = `${c.s.getBoundingClientRect().width}px`; });
  name.classList.add("decoding");
  const start = performance.now();
  const frame = (now) => {
    let done = true;
    chars.forEach((c, i) => {
      if (!c.s) return;
      const settle = 250 + i * 45;
      if (now - start < settle) { done = false; c.s.textContent = glyphs[(Math.random() * glyphs.length) | 0]; }
      else c.s.textContent = c.ch;
    });
    if (!done) requestAnimationFrame(frame);
    else { name.textContent = text; name.classList.remove("decoding"); }
  };
  requestAnimationFrame(frame);
}

// Hero: "I build ___" cycles through its words with the same decode effect.
const rotator = document.querySelector(".rotate[data-words]");
if (rotator) {
  const words = rotator.dataset.words.split("|");
  // Show a phrase with its verb in the body color and the rest in red.
  const show = (phrase) => {
    const [verb, ...rest] = phrase.split(" ");
    const v = document.createElement("span");
    v.className = "verb";
    v.textContent = verb;
    rotator.replaceChildren(v, ` ${rest.join(" ")}`);
  };
  if (reduce) {
    rotator.textContent = `${words.slice(0, -1).join(", ")} and ${words.at(-1)}.`;
  } else {
    const glyphs = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789/<>#%&";
    let index = 0, visible = true;
    new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(rotator);
    const decodeTo = (word) => {
      const start = performance.now();
      const frame = (now) => {
        const t = now - start;
        let out = "", done = true;
        [...word].forEach((ch, i) => {
          if (ch === " " || t > 120 + i * 40) out += ch;
          else { out += glyphs[(Math.random() * glyphs.length) | 0]; done = false; }
        });
        if (done) show(word);
        else { rotator.textContent = out; requestAnimationFrame(frame); }
      };
      requestAnimationFrame(frame);
    };
    setInterval(() => {
      if (!visible || document.hidden) return;
      index = (index + 1) % words.length;
      decodeTo(words[index]);
    }, 2400);
  }
}

// Cards: tilt and a light that follows the cursor (mouse only).
if (fine && !reduce) {
  document.querySelectorAll(".fx").forEach((card) => {
    const tilt = card.classList.contains("tilt");
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      card.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      if (tilt) {
        card.style.setProperty("--ry", `${((x - 0.5) * 10).toFixed(2)}deg`);
        card.style.setProperty("--rx", `${((0.5 - y) * 8).toFixed(2)}deg`);
      }
    });
    card.addEventListener("pointerleave", () => {
      card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg");
    });
  });

  // Cursor glow.
  const glow = document.createElement("div");
  glow.className = "cursor-glow";
  glow.setAttribute("aria-hidden", "true");
  document.body.append(glow);
  let gx = innerWidth / 2, gy = innerHeight / 3, tx = gx, ty = gy;
  addEventListener("pointermove", (e) => { tx = e.clientX; ty = e.clientY; glow.classList.add("on"); }, { passive: true });
  document.addEventListener("pointerleave", () => glow.classList.remove("on"));
  const follow = () => {
    gx += (tx - gx) * 0.18; gy += (ty - gy) * 0.18;
    glow.style.transform = `translate(${gx - 250}px, ${gy - 250}px)`;
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
}

// Skill cards: hovering shows the back, moving away shows the front,
// and a click, tap, Enter or Space always toggles between the two.
document.querySelectorAll(".flip").forEach((card) => {
  const toggle = () => card.classList.toggle("flipped");
  if (fine) {
    card.addEventListener("pointerenter", () => card.classList.add("flipped"));
    card.addEventListener("pointerleave", () => card.classList.remove("flipped"));
  }
  card.addEventListener("click", toggle);
  card.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
});

// Mobile menu.
const menuBtn = document.querySelector(".menu-btn");
const menu = document.getElementById("site-menu");
if (menuBtn && menu) {
  menuBtn.hidden = false;
  const setOpen = (open) => { menu.classList.toggle("open", open); menuBtn.setAttribute("aria-expanded", String(open)); };
  menuBtn.addEventListener("click", () => setOpen(menuBtn.getAttribute("aria-expanded") !== "true"));
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menu.classList.contains("open")) { setOpen(false); menuBtn.focus(); } });
  document.addEventListener("click", (e) => { if (!e.target.closest(".site-nav")) setOpen(false); });
}
