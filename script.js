"use strict";

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(svg.namespaceURI, "use");
  use.setAttribute("href", "#" + name);
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("icon");
  svg.append(use);
  return svg;
}

// Zakładki działają również po odświeżeniu i przy użyciu przycisków Wstecz / Dalej.
function setupNavigation() {
  const pages = $$(".page");
  const links = $$(".tabs a");
  const labels = { start: "Strefa fana", gra: "Łap gwiazdy", teksty: "Teksty", pytania: "Pytania" };
  $(".footer-row").append($(".socials").cloneNode(true));

  function showPage() {
    const current = pages.find(page => "#" + page.id === location.hash) ?? pages[0];
    if (current.id !== "gra") game.pause();
    for (const page of pages) page.hidden = page !== current;
    for (const link of links) {
      if (link.hash === "#" + current.id) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    document.title = "Young Multi — " + labels[current.id];
    window.scrollTo(0, 0);
    if (document.activeElement?.closest("[hidden]")) $("#content").focus({preventScroll: true});
  }

  $(".skip").addEventListener("click", event => {
    event.preventDefault();
    $("#content").focus();
  });
  document.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || link.classList.contains("skip") || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (link.hash === location.hash) {
      event.preventDefault();
      window.scrollTo(0, 0);
    }
  });
  window.addEventListener("hashchange", showPage);
  showPage();
}

// Fragmenty pochodzą z podlinkowanych utworów. Strona nie odtwarza muzyki.
const tracks = [
  {
    title: "K4FLE!",
    artist: "Young Multi & Fast Life Sharky feat. Żabson",
    excerpt: "Jedna gwiazda, druga gwiazda, siódma gwiazda, wielki wóz",
    lyrics: "https://teksciory.interia.pl/teksty-piosenek/hip-hop/news-young-multi-k4fle-ft-zabson%2CnId%2C22686652",
    video: "https://www.youtube.com/watch?v=p9m0o6E-zQk"
  },
  {
    title: "Plecak",
    artist: "Young Multi",
    excerpt: "Plecak pełen cashu wypełniony aż po brzegi",
    lyrics: "https://www.tekstowo.pl/young-multi/plecak",
    video: "https://www.youtube.com/watch?v=m9WausKeEpg"
  },
  {
    title: "Trap",
    artist: "Young Multi",
    excerpt: "Nie słyszę Cię no bo zagłusza bass",
    lyrics: "https://www.tekstowo.pl/young-multi/trap",
    video: "https://www.youtube.com/watch?v=XGbtflt5Fx0"
  }
];

function setupLyrics() {
  const buttons = tracks.map((track, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "track";
    button.append(icon("music"), track.title, $(".wave").cloneNode(true));
    button.addEventListener("click", () => select(index));
    $("#tracklist").append(button);
    return button;
  });

  function select(index) {
    const track = tracks[index];
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", i === index));
    $("#song-title").textContent = track.title;
    $("#song-credit").textContent = track.artist;
    $("#quote").textContent = "„" + track.excerpt + "”";
    $("#quote").cite = track.lyrics;
    $("#full-text").href = track.lyrics;
    $("#video").href = track.video;
  }
  select(0);
}

// Gra korzysta z zegara przeglądarki, więc długość rundy nie zależy od liczby klatek.
function setupGame() {
  const duration = 20000;
  const storageKey = "ym-stars-best-v1";
  const board = $("#pads");
  const overlay = $("#overlay");
  const playButton = $("#play");
  const pauseButton = $("#pause");
  const clock = $("#clock");
  const timebar = $("#timebar");
  const scoreLabel = $("#score");
  const multiplierLabel = $("#multiplier");
  const bestLabel = $("#high-score");
  let best = 0;
  try {
    best = Number(localStorage.getItem(storageKey)) || 0;
  } catch { /* Tryb prywatny może wyłączyć pamięć lokalną. */ }
  bestLabel.textContent = best;

  let phase = "ready";
  let score = 0;
  let streak = 0;
  let target = -1;
  let remaining = duration;
  let deadline = 0;
  let nextChange = 0;
  let frame = 0;
  const multiplier = () => Math.min(4, 1 + Math.floor(streak / 5));
  const pads = Array.from({length: 9}, (_, index) => {
    const pad = document.createElement("button");
    pad.type = "button";
    pad.className = "pad";
    pad.disabled = true;
    pad.setAttribute("aria-label", "Pole " + (index + 1));
    const digit = document.createElement("span");
    digit.textContent = index + 1;
    pad.append(digit);
    pad.addEventListener("click", () => hit(index));
    board.append(pad);
    return pad;
  });

  function drawClock() {
    const stamp = (Math.ceil(remaining / 100) / 10).toFixed(1).replace(".", ",") + " s";
    if (clock.textContent !== stamp) clock.textContent = stamp;
    timebar.style.transform = "scaleX(" + remaining / duration + ")";
  }

  function drawScore() {
    scoreLabel.textContent = score;
    multiplierLabel.textContent = "×" + multiplier();
  }

  function setPad(index, type) {
    const pad = pads[index];
    pad.dataset.type = type;
    pad.querySelector("svg")?.remove();
    const label = { star: "gwiazda", cross: "iks", empty: "puste" }[type];
    pad.setAttribute("aria-label", "Pole " + (index + 1) + ", " + label);
    if (type !== "empty") {
      pad.querySelector(".gain")?.remove();
      pad.append(icon(type));
    }
  }

  function shuffle(now) {
    let next;
    do { next = Math.floor(Math.random() * pads.length); } while (next === target);
    target = next;
    const cross = (target + 1 + Math.floor(Math.random() * 8)) % 9;
    pads.forEach((pad, index) => {
      const type = index === target ? "star" : index === cross ? "cross" : "empty";
      if (pad.dataset.type !== type) setPad(index, type);
    });
    nextChange = now + 1450 - 650 * (1 - remaining / duration);
  }

  function flash(index, amount) {
    if (reducedMotion.matches) return;
    const pop = document.createElement("b");
    pop.className = "gain";
    pop.setAttribute("aria-hidden", "true");
    pop.textContent = "+" + amount;
    pads[index].append(pop);
    pop.addEventListener("animationend", () => pop.remove(), {once: true});
  }

  function hit(index) {
    if (phase !== "playing") return;
    const now = performance.now();
    if (now >= deadline) return finish();
    if (now >= nextChange) {
      streak = 0;
      shuffle(now);
    } else if (index === target) {
      const amount = 10 * multiplier();
      score += amount;
      streak++;
      shuffle(now);
      flash(index, amount);
    } else {
      streak = 0;
      if (pads[index].dataset.type === "cross") {
        score = Math.max(0, score - 10);
        shuffle(now);
      }
    }
    drawScore();
  }

  function tick(now) {
    if (phase !== "playing") return;
    remaining = Math.min(duration, Math.max(0, deadline - now));
    if (remaining === 0) return finish();
    drawClock();
    if (now >= nextChange) {
      streak = 0;
      drawScore();
      shuffle(now);
    }
    frame = requestAnimationFrame(tick);
  }

  function showOverlay(title, detail, action) {
    cancelAnimationFrame(frame);
    pauseButton.disabled = true;
    board.inert = true;
    pads.forEach(pad => { pad.disabled = true; });
    $("#game-message").textContent = title;
    $("#game-detail").textContent = detail;
    playButton.textContent = action;
    $("#restart").hidden = phase !== "paused";
    overlay.hidden = false;
  }

  function finish() {
    phase = "finished";
    remaining = 0;
    drawClock();
    const record = score > best;
    if (record) {
      best = score;
      bestLabel.textContent = best;
      try { localStorage.setItem(storageKey, String(best)); } catch { /* Rekord pozostaje w sesji. */ }
    }
    showOverlay(record ? "Nowy rekord!" : "Koniec rundy", "Wynik " + score + " pkt  ·  Rekord " + best + " pkt", "Zagraj ponownie");
  }

  function pause() {
    if (phase !== "playing") return;
    remaining = Math.max(0, deadline - performance.now());
    if (!remaining) return finish();
    phase = "paused";
    drawClock();
    showOverlay("Pauza", "Twój wynik to " + score + " pkt.", "Wznów grę");
  }

  function start(reset) {
    if (phase === "playing") return;
    if (reset) {
      score = 0;
      streak = 0;
      remaining = duration;
      target = -1;
    }
    const now = performance.now();
    phase = "playing";
    deadline = now + remaining;
    overlay.hidden = true;
    pauseButton.disabled = false;
    board.inert = false;
    pads.forEach(pad => { pad.disabled = false; });
    drawScore();
    drawClock();
    shuffle(now);
    const machine = $("#machine");
    const box = machine.getBoundingClientRect();
    if (box.bottom > innerHeight || box.top < 0) machine.scrollIntoView({block: "center"});
    frame = requestAnimationFrame(tick);
  }

  playButton.addEventListener("click", () => start(phase !== "paused"));
  $("#restart").addEventListener("click", () => start(true));
  pauseButton.addEventListener("click", pause);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  window.addEventListener("pagehide", pause);
  document.addEventListener("keydown", event => {
    if ($("#gra").hidden || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.code === "Space" && (phase === "playing" || phase === "paused")) {
      if (event.target.closest("#restart")) return;
      event.preventDefault();
      if (!event.repeat) phase === "playing" ? pause() : start(false);
    }
    if (event.repeat || phase !== "playing") return;
    if (event.key === "Escape") pause();
    if (/^[1-9]$/.test(event.key)) hit(Number(event.key) - 1);
  });
  return {pause};
}

function celebrate() {
  if (reducedMotion.matches) return;
  const colors = ["#c9ff0a", "#f7f7f3", "#94b600"];
  for (let i = 0; i < 50; i++) {
    const piece = document.createElement("i");
    piece.className = "confetti";
    piece.setAttribute("aria-hidden", "true");
    piece.style.background = colors[i % colors.length];
    piece.style.left = Math.random() * 98 + "%";
    piece.style.animationDelay = Math.random() * .65 + "s";
    piece.style.setProperty("--sway", (Math.random() * 24 - 12) + "vw");
    piece.addEventListener("animationend", () => piece.remove(), {once: true});
    $("#pytania").append(piece);
  }
}

// „Nie” może zmieniać położenie tylko w swojej połowie pola odpowiedzi.
function setupQuestions() {
  const title = $("#quiz-title");
  const firstQuestion = title.textContent;
  const no = $("#no");
  const zone = $("#escape-zone");
  const joke = $("#joke");
  const jokes = ["Pudło!", "Prawie…", "Ten przycisk ma własne zdanie.", "Niezły refleks. Jeszcze raz?", "„Nie” wyszło na chwilę."];
  let attempts = 0;

  function stage(number) {
    $("#first-answers").hidden = number !== 1;
    $("#last-answers").hidden = number !== 2;
    $("#repeat").hidden = number !== 3;
    $(".steps").classList.toggle("next", number !== 1);
    $("#question-number").textContent = number === 3 ? "Wynik ankiety" : "Pytanie " + number + " z 2";
    joke.textContent = "";
    if (number === 1) {
      $(".confetti").forEach(piece => piece.remove());
      title.textContent = firstQuestion;
      attempts = 0;
      no.classList.remove("escaped");
      no.style.left = no.style.top = "0";
    } else if (number === 2) {
      title.textContent = "Czy Nataniel to piękny, seksowny mężczyzna?";
    } else {
      title.textContent = "Dwa razy tak!";
      joke.textContent = attempts > 0
        ? "Próby złapania „Nie” — " + attempts + ". Nataniel uznaje wynik za jednomyślny."
        : "Nataniel już zamawia ramkę na ten wynik.";
      celebrate();
    }
    title.focus({preventScroll: true});
  }

  function dodge() {
    if ($("#last-answers").hidden) return;
    no.classList.add("escaped");
    const down = attempts % 2 === 0;
    const space = Math.max(0, zone.clientWidth - no.offsetWidth);
    const maxLeftPercent = 100 * space / Math.max(1, zone.clientWidth);
    no.style.left = (Math.random() * maxLeftPercent) + "%";
    no.style.top = down ? "calc(100% - " + no.offsetHeight + "px)" : "0";
    joke.textContent = jokes[attempts % jokes.length];
    attempts++;
  }

  $$("#first-answers button").forEach(button => button.addEventListener("click", () => stage(2)));
  $("#yes").addEventListener("click", () => stage(3));
  $("#repeat").addEventListener("click", () => stage(1));
  no.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") dodge(); });
  no.addEventListener("pointerdown", event => {
    event.preventDefault();
    if (event.pointerType !== "mouse") dodge();
  });
  no.addEventListener("click", event => {
    event.preventDefault();
    if (!event.detail) dodge();
  });
}

const game = setupGame();
setupLyrics();
setupQuestions();
setupNavigation();
