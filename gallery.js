(() => {
  "use strict";

  const byId = id => document.getElementById(id);
  const works = (window.GALLERY || []).filter(work => work.characters?.length);
  const title = window.GALLERY_TITLE || document.title;
  const cards = byId("cards");
  const viewer = byId("viewer");
  const photo = byId("illustration");
  const dialogue = byId("dialogue");
  const download = byId("download");
  const weather = byId("weather");
  const entry = byId("entry");
  let nickname = "";
  try { nickname = localStorage.getItem("noel-name") || ""; } catch {}
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const all = works.flatMap((work, w) => work.characters.map((_, c) => ({ w, c })));
  let activeWork;
  let homeScroll = 0;
  let castScroll = 0;
  let pages = [];
  let pageIndex = 0;
  let typing = 0;

  // 메뉴, 미리보기, 감상 화면을 브라우저의 뒤로 가기와 연결합니다.
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  function navigate(page) {
    history.pushState({ noel: page }, "");
    render();
  }

  function card(label, src, position, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "card";
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.draggable = false;
    img.loading = "lazy";
    img.onerror = () => button.classList.add("missing");
    if (position) img.style.objectPosition = position;
    img.src = src;
    const caption = document.createElement("span");
    caption.className = "label";
    caption.innerHTML = '<svg aria-hidden="true"><use href="#spark"/></svg><span></span><svg aria-hidden="true"><use href="#spark"/></svg>';
    caption.querySelector("span").textContent = label;
    button.append(img, caption);
    button.addEventListener("click", onClick);
    return button;
  }

  function animateIn(el) {
    if (reduced.matches) return;
    el.getAnimations().forEach(animation => animation.cancel());
    el.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 290, easing: "ease-out" });
  }

  function render() {
    const page = history.state?.noel;
    const work = works[page?.work];
    const workIndex = work ? page.work : -1;
    const item = all[page?.item];
    const wasViewing = viewer.open;
    const oldWork = activeWork;
    if (viewer.open && !item) {
      clearTimeout(typing);
      viewer.close();
    }

    if (activeWork !== workIndex) {
      activeWork = workIndex;
      byId("gallery").classList.toggle("people", Boolean(work));
      byId("home").hidden = !work;
      byId("heading").textContent = work?.title ?? title;
      byId("hint").textContent = !works.length ? "등록된 작품이 없어요" :
        work ? "캐릭터를 선택해 주세요" : "작품을 선택해 주세요";
      if (work) {
        cards.replaceChildren(...work.characters.map((person, c) => {
          const preview = card(person.name, person.image, person.position, () => {
            castScroll = window.scrollY;
            navigate({ work: workIndex, item: all.findIndex(x => x.w === workIndex && x.c === c) });
          });
          preview.setAttribute("aria-haspopup", "dialog");
          return preview;
        }));
      } else {
        cards.replaceChildren(...works.map((story, w) => {
          const first = story.characters[0];
          return card(story.title, story.cover || first.image, story.position || first.position, () => {
            homeScroll = castScroll = window.scrollY;
            // 인물이 한 명이면 선택 화면을 건너뛰고 바로 보여 줍니다.
            navigate(story.characters.length === 1 ? { item: all.findIndex(x => x.w === w) } : { work: w });
          });
        }));
      }
      if (oldWork !== undefined) {
        animateIn(cards);
        if (work) byId("heading").focus({ preventScroll: true });
        else cards.children[oldWork]?.focus({ preventScroll: true });
      }
      window.scrollTo(0, work ? 0 : homeScroll);
    }
    if (item) {
      if (!viewer.open) {
        showDialogue(true);
        viewer.showModal();
      }
      showImage(item);
    } else {
      if (wasViewing) window.scrollTo(0, castScroll);
      document.title = work ? work.title + " · " + title : title;
    }
  }

  // 첫 화면에서 바로 열었으면 전체를, 캐릭터 선택 화면에서 열었으면 그 작품 안에서 순환합니다.
  function sequence() {
    return activeWork < 0 ? all : all.filter(x => x.w === activeWork);
  }

  function turn(step) {
    if (!viewer.open) return;
    const page = history.state.noel;
    const list = sequence();
    if (list.length <= 1) return;
    const current = list.indexOf(all[page.item]);
    const next = list[(current + step + list.length) % list.length];
    history.replaceState({ noel: { ...page, item: all.indexOf(next) } }, "");
    showImage(next);
  }

  function showImage({ w, c }) {
    const work = works[w];
    const person = work.characters[c];
    document.title = person.name + " · " + work.title + " · " + title;
    byId("work-title").textContent = work.title;
    byId("speaker").textContent = person.name;
    pages = personal(person.line ?? "").split(/\n\s*\n/).map(text => text.trim()).filter(Boolean);
    speak(0);
    byId("image-error").hidden = true;
    photo.hidden = false;
    photo.alt = person.alt || person.name + "의 크리스마스 일러스트";
    photo.style.setProperty("--focus", person.position || "center");
    photo.src = person.image;
    byId("backdrop").src = person.image;
    download.hidden = false;
    download.href = person.image;
    const ext = person.image.match(/\.([a-z0-9]+)(?:[?#].*)?$/i)?.[1];
    download.download = (work.title + "_" + person.name).replace(/[\\/:*?"<>|]/g, "_") + (ext ? "." + ext : "");
    const list = sequence();
    byId("previous").hidden = byId("following").hidden = list.length < 2;
    const here = list.findIndex(x => x.w === w && x.c === c);
    for (const step of [1, -1]) {
      const near = list[(here + step + list.length) % list.length];
      new Image().src = works[near.w].characters[near.c].image;
    }
    animateIn(photo);
    animateIn(dialogue);
  }

  // 대사의 {user}를 닉네임으로 바꿉니다. {user}은/는처럼 적으면 받침에 맞는 조사를 고릅니다.
  function personal(text) {
    return text.replace(/\{\{?\s*user\s*\}?\}(이에요\/예요|이야\/야|으로\/로|은\/는|이\/가|을\/를|과\/와|아\/야|이\/)?/gi, (_, pair) => {
      if (!pair) return nickname;
      const code = nickname.charCodeAt(nickname.length - 1) - 0xac00;
      const tail = code >= 0 && code < 11172 ? code % 28 : 0;
      const [closed, opened] = pair.split("/");
      return nickname + (tail && !(closed === "으로" && tail === 8) ? closed : opened);
    });
  }

  function askName() {
    byId("nickname").value = nickname;
    entry.showModal();
    byId("nickname").select();
  }

  // 대사를 한 글자씩 보여 줍니다. 남은 글자도 투명하게 자리를 잡아 줄바꿈이 흔들리지 않습니다.
  function speak(index) {
    clearTimeout(typing);
    pageIndex = index;
    const text = pages[index] ?? "";
    const letters = Array.from(text);
    let shown = 0;
    byId("spoken").textContent = text;
    byId("quote").scrollTop = 0;
    dialogue.dataset.state = "typing";
    const write = () => {
      byId("said").textContent = letters.slice(0, shown).join("");
      byId("unsaid").textContent = letters.slice(shown).join("");
      if (shown >= letters.length) return finish();
      const last = letters[shown - 1];
      const pause = /[.!?…]/.test(last) && !/[.!?…]/.test(letters[shown]) ? 260 : last === "," ? 140 : 42;
      shown++;
      typing = setTimeout(write, pause);
    };
    if (reduced.matches) finish();
    else write();
  }

  function finish() {
    clearTimeout(typing);
    const more = pageIndex < pages.length - 1;
    byId("said").textContent = pages[pageIndex] ?? "";
    byId("unsaid").textContent = "";
    dialogue.dataset.state = more ? "more" : "end";
    byId("advance").querySelector("use").setAttribute("href", more ? "#more" : "#flake");
    byId("advance").setAttribute("aria-label", more ? "다음 대사" : "대사 끝");
  }

  function advance() {
    if (dialogue.hidden) showDialogue(true);
    else if (dialogue.dataset.state === "typing") finish();
    else if (dialogue.dataset.state === "more") speak(pageIndex + 1);
  }

  function showDialogue(visible) {
    const toggle = byId("toggle-line");
    dialogue.hidden = !visible;
    toggle.title = visible ? "대사 숨기기 (H)" : "대사 보기 (H)";
    toggle.setAttribute("aria-label", visible ? "대사 숨기기" : "대사 보기");
    toggle.querySelector("use").setAttribute("href", visible ? "#eye" : "#eye-off");
  }

  photo.addEventListener("error", () => {
    photo.hidden = true;
    download.hidden = true;
    byId("image-error").hidden = false;
  });
  byId("toggle-line").addEventListener("click", () => showDialogue(dialogue.hidden));
  // 그림이나 대사창 어디를 눌러도 대사가 진행됩니다.
  viewer.addEventListener("click", event => {
    if (!event.target.closest("a, button:not(#advance)")) advance();
  });
  byId("previous").addEventListener("click", () => turn(-1));
  byId("following").addEventListener("click", () => turn(1));
  byId("home").addEventListener("click", () => history.back());
  byId("exit").addEventListener("click", () => history.back());
  viewer.addEventListener("cancel", event => {
    event.preventDefault();
    history.back();
  });
  window.addEventListener("popstate", render);
  document.addEventListener("keydown", event => {
    if (entry.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (viewer.open && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      turn(event.key === "ArrowLeft" ? -1 : 1);
    } else if (viewer.open && event.code === "KeyH" && !event.repeat) {
      showDialogue(dialogue.hidden);
    } else if (viewer.open && ["Enter", " "].includes(event.key) && !event.target.closest("a, button")) {
      event.preventDefault();
      if (!event.repeat) advance();
    } else if (event.key === "Escape" && !viewer.open && activeWork >= 0 && !event.repeat) {
      history.back();
    }
  });

  let swipe;
  viewer.addEventListener("touchstart", event => {
    swipe = event.touches.length === 1 && !event.target.closest("button, a") ? event.touches[0] : null;
  }, { passive: true });
  viewer.addEventListener("touchcancel", () => { swipe = null; });
  viewer.addEventListener("touchend", event => {
    if (!swipe) return;
    const dx = event.changedTouches[0].clientX - swipe.clientX;
    const dy = event.changedTouches[0].clientY - swipe.clientY;
    swipe = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
  }, { passive: true });

  function setSnow(enabled) {
    const snow = byId("snow");
    snow.hidden = !enabled;
    weather.setAttribute("aria-checked", String(enabled));
    if (!enabled || snow.childElementCount) return;
    const random = (min, max) => min + (max - min) * Math.random();
    const flakes = document.createDocumentFragment();
    const count = Math.min(100, Math.ceil(innerWidth / 14));
    for (let i = 0; i < count; ++i) {
      const dot = document.createElement("i");
      const speed = random(9, 24);
      dot.style.setProperty("--x", random(0, 100) + "%");
      dot.style.setProperty("--size", random(1.3, 4.2) + "px");
      dot.style.setProperty("--speed", speed + "s");
      dot.style.setProperty("--delay", -random(0, speed) + "s");
      dot.style.setProperty("--opacity", random(.3, .92));
      dot.style.setProperty("--drift", random(-70, 70) + "px");
      flakes.append(dot);
    }
    snow.append(flakes);
  }
  let savedSnow;
  try { savedSnow = localStorage.getItem("noel-snow"); } catch {}
  setSnow(savedSnow == null ? !reduced.matches : savedSnow === "on");
  weather.addEventListener("click", () => {
    const enabled = byId("snow").hidden;
    setSnow(enabled);
    try { localStorage.setItem("noel-snow", enabled ? "on" : "off"); } catch {}
  });

  byId("entry-title").textContent = title;
  byId("guest").textContent = nickname;
  byId("rename").hidden = !nickname;
  byId("rename").addEventListener("click", askName);
  byId("nickname").addEventListener("input", event => event.target.setCustomValidity(""));
  byId("entry-form").addEventListener("submit", event => {
    const input = byId("nickname");
    const value = input.value.trim();
    if (!value) {
      event.preventDefault();
      input.setCustomValidity("닉네임을 입력해 주세요.");
      input.reportValidity();
      return;
    }
    nickname = value;
    try { localStorage.setItem("noel-name", nickname); } catch {}
    byId("guest").textContent = nickname;
    byId("rename").hidden = false;
    if (viewer.open) showImage(all[history.state.noel.item]);
  });
  // 처음 입장할 때는 닉네임을 적어야 닫힙니다. 나중에 바꿀 때는 Esc로 취소할 수 있습니다.
  entry.addEventListener("cancel", event => { if (!nickname) event.preventDefault(); });
  entry.addEventListener("close", () => { if (!nickname) askName(); });
  render();
  if (!nickname) askName();
})();
