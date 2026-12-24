"use strict";

/* ---------- Type de fête : index.html (mariage) ou anniversaire.html ---------- */

const EVENT = document.body.dataset.event || "wedding";
const IS_BIRTHDAY = EVENT === "birthday";
const INFO_PAGE = IS_BIRTHDAY ? "fete" : "mariage";  // première étape : prénoms et date obligatoires

/* ---------- Réponses : même forme que docs/schema-json.md ---------- */

const newTrack = () => ({ title: "", artist: "", manual: true });
const newMoment = (type) => ({ type, label: "", track: newTrack(), notes: "", trustDj: false, surpriseAfter: false });
const newClub = () => ({ name: "", city: "", years: "", tracks: [] });
const newProfile = () => ({
  name: "", birthYear: null, grewUpIn: "", clubs: [], radios: [], radiosOther: "",
  concerts: "", favoriteArtists: [], listensNow: "",
  ...(IS_BIRTHDAY && { memory: { track: newTrack(), notes: "" } }),
});

const FIXED_MOMENTS = IS_BIRTHDAY
  ? ["guestOfHonourEntrance", "birthdayCake", "lastSong"]
  : ["coupleEntrance", "firstDance", "cake", "lastSong"];

const WEDDING_INFO = {
  wedding: {
    partnerNames: ["", ""], date: "",
    venue: { name: "", city: "" }, guestCount: null,
    schedule: { cocktail: "", dinner: "", firstDance: "" },
    ceremony: { onSite: null, equipmentNeeded: null, notes: "" },
  },
};
const BIRTHDAY_INFO = {
  birthday: {
    firstName: "", date: "", age: null,
    respondent: null, respondentName: "", surprise: null,
    venue: { name: "", city: "" }, guestCount: null,
    schedule: { arrival: "", dinner: "", dancing: "", surpriseEntrance: "" },
    theme: "",
  },
  animations: { notes: "", microphoneNeeded: null },
};

const answers = {
  version: 1,
  eventType: EVENT,
  ...(IS_BIRTHDAY ? BIRTHDAY_INFO : WEDDING_INFO),
  keyMoments: FIXED_MOMENTS.map(newMoment),
  playlists: { links: [], mustPlay: [], ifPossible: [] },
  blacklist: { tracks: [], styles: [], notes: "" },
  profiles: IS_BIRTHDAY ? [newProfile()] : [newProfile(), newProfile()],
  guests: {
    ages: { "20-35": null, "35-50": null, "50-65": null, "65+": null },
    children: null, musicalCultures: [], musicalCulturesOther: "", groups: "",
  },
  mood: {
    cocktail: { styles: [], energy: null },
    dinner: { styles: [], energy: null },
    party: { styles: [], energy: null },
    frenchShare: null, decades: [], ending: null,
  },
  finalNotes: "",
};

/** Les prénoms des fêtés : deux pour un mariage, un pour un anniversaire. */
const mainNames = () => (IS_BIRTHDAY ? [answers.birthday.firstName] : answers.wedding.partnerNames);
const mainDate = () => (IS_BIRTHDAY ? answers.birthday : answers.wedding).date;

/** À qui l’on parle : les mariés, la personne fêtée, ou le proche qui répond pour elle. */
function readerNames() {
  const isRelative = IS_BIRTHDAY && answers.birthday.respondent === "relative";
  return (isRelative ? [answers.birthday.respondentName] : mainNames()).filter(Boolean).join(" et ");
}

/* ---------- Outils ---------- */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const cloneTemplate = (id) => document.getElementById(id).content.cloneNode(true);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);

/** "venue.city" → [objet venue, "city"] */
function resolve(base, path) {
  const keys = path.split(".");
  const last = keys.pop();
  return [keys.reduce((object, key) => object[key], base), last];
}

/* ---------- Liaison entre les champs et les réponses ---------- */

const CONVERT = {
  text: { read: (input) => input.value.trim(), write: (input, value) => { input.value = value; } },
  number: {
    read(input) {
      const digits = input.value.replace(/\D/g, "");
      if (digits !== input.value) input.value = digits;
      return digits ? Number(digits) : null;
    },
    write: (input, value) => { input.value = value ?? ""; },
  },
  list: {
    read: (input) => input.value.split(",").map((item) => item.trim()).filter(Boolean),
    write: (input, value) => { input.value = value.join(", "); },
  },
  boolean: { read: (input) => input.checked, write: (input, value) => { input.checked = value; } },
};

function mount(root, base) {
  for (const input of $$("[data-bind]", root)) {
    const [object, key] = resolve(base, input.dataset.bind);
    const { read, write } = CONVERT[input.dataset.type || "text"];
    const picker = input.closest(".picker");
    const markEmpty = () => picker?.classList.toggle("empty", !input.value);
    write(input, object[key]);
    markEmpty();
    const save = () => { object[key] = read(input); markEmpty(); };
    input.addEventListener("input", save);
    input.addEventListener("change", save);
  }
  for (const box of $$("[data-choice]", root)) mountOptions(box, base, box.dataset.choice, "single");
  for (const box of $$("[data-chips]", root)) mountOptions(box, base, box.dataset.chips, "multiple");
  for (const box of $$("[data-scale]", root)) mountOptions(box, base, box.dataset.scale, "scale");
  for (const box of $$("[data-tracks]", root)) mountTrackList(box, base);
  for (const box of $$("[data-track]", root)) {
    const [object, key] = resolve(base, box.dataset.track);
    const row = trackRow(object[key]);
    row.classList.add("track-single");
    box.replaceWith(row);
  }
}

let groupCount = 0;

/** Pastilles à choix unique ou multiple, et curseur à cinq crans. Un second appui annule le choix. */
function mountOptions(box, base, path, kind) {
  const [object, key] = resolve(base, path);
  const multiple = kind === "multiple";
  const name = `group-${++groupCount}`;
  const holder = el("div", { className: kind === "scale" ? "scale" : "chips" });

  for (const [value, label] of OPTIONS[box.dataset.options]) {
    const input = el("input", { type: multiple ? "checkbox" : "radio", name });
    input.checked = multiple ? object[key].includes(value) : object[key] === value;
    input.addEventListener("click", () => {
      if (multiple) {
        object[key] = object[key].filter((item) => item !== value);
        if (input.checked) object[key].push(value);
      } else {
        if (object[key] === value) input.checked = false;
        object[key] = input.checked ? value : null;
      }
      box.dispatchEvent(new CustomEvent("choice", { bubbles: true }));
    });
    const text = el("span", { textContent: kind === "scale" ? "" : label });
    if (kind === "scale") input.setAttribute("aria-label", label);
    holder.append(el("label", { className: kind === "scale" ? "" : "chip" }, input, text));
  }

  if (kind === "scale") {
    holder.setAttribute("role", "radiogroup");
    holder.setAttribute("aria-label", box.dataset.label);
    const ends = el("div", { className: "scale-ends" },
      el("span", { textContent: box.dataset.low }), el("span", { textContent: box.dataset.high }));
    ends.setAttribute("aria-hidden", "true");
    box.classList.add("scale-wrap");
    box.append(holder, ends);
  } else {
    box.append(holder);
  }
}

/* ---------- Recherche iTunes ---------- */

const SEARCH_DELAY = 450;        // pause dans la frappe avant de chercher
const SEARCHES_PER_MINUTE = 18;  // Apple limite à environ 20
const SEARCH_TIMEOUT = 10000;
const RESULTS_SHOWN = 6;
const searchCache = new Map();
let searchTimes = [];

const wait = (ms) => new Promise((resolveWait) => setTimeout(resolveWait, ms));
const simplify = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Renvoie des morceaux au format de docs/schema-json.md. Rejette si la recherche échoue ou est annulée. */
async function searchTracks(term, signal) {
  const cacheKey = term.toLowerCase();
  if (searchCache.has(cacheKey)) return searchCache.get(cacheKey);

  for (;;) {
    const now = Date.now();
    searchTimes = searchTimes.filter((time) => now - time < 60000);
    if (searchTimes.length < SEARCHES_PER_MINUTE) break;
    await wait(500);
    signal.throwIfAborted();
  }
  searchTimes.push(Date.now());

  // Jamais media=music : sur iPhone, Apple redirige alors vers musics:// et la recherche échoue.
  const query = new URLSearchParams({ term, entity: "song", country: "FR", limit: "25" });
  const request = fetch(`https://itunes.apple.com/search?${query}`, { signal, credentials: "omit" })
    .then((response) => {
      if (!response.ok) throw new Error(`iTunes ${response.status}`);
      return response.json();
    });
  const timeout = wait(SEARCH_TIMEOUT).then(() => { throw new Error("iTunes ne répond pas"); });
  const { results } = await Promise.race([request, timeout]);
  const tracks = tidyResults(results, term);
  searchCache.set(cacheKey, tracks);
  return tracks;
}

/** Un même morceau revient par compilation : on n’en garde qu’un, avec l’année la plus ancienne. */
function tidyResults(results, term) {
  const wantsKaraoke = /karaok/i.test(term);
  const found = new Map();
  for (const result of results) {
    if (result.kind !== "song") continue;
    const { trackName: title, artistName: artist, collectionName: album = "" } = result;
    if (!wantsKaraoke && /karaok/i.test(`${title} ${artist} ${album}`)) continue;
    const year = Number((result.releaseDate || "").slice(0, 4)) || null;
    const key = `${simplify(title)}|${simplify(artist)}`;
    const known = found.get(key);
    if (known) {
      if (year && (!known.year || year < known.year)) known.year = year;
      continue;
    }
    found.set(key, {
      title, artist, album, year,
      durationMs: result.trackTimeMillis || 0,
      itunesId: result.trackId,
      previewUrl: result.previewUrl || "",
      artworkUrl: result.artworkUrl100 || "",
      manual: false,
    });
  }
  return [...found.values()].slice(0, RESULTS_SHOWN);
}

/* ---------- Morceaux ---------- */

function resetTrack(track, values = newTrack()) {
  for (const key of Object.keys(track)) delete track[key];
  Object.assign(track, values);
}

/**
 * Une ligne de morceau : recherche, morceau choisi, ou saisie à la main.
 * Un texte tapé sans rien choisir est gardé comme titre : aucune réponse n’est perdue.
 */
function trackRow(track, { onRemove, onChosen } = {}) {
  const row = $(".track", cloneTemplate("tpl-track"));
  const search = $("[data-search]", row);
  const chosen = $(".track-chosen", row);
  const manual = $(".track-inputs", row);
  const title = $("[data-title]", row);
  const artist = $("[data-artist]", row);
  const remove = $("[data-remove]", row);
  const results = $(".results", row);
  let byHand = Boolean(track.artist && !track.itunesId);
  let timer = 0;
  let controller = null;

  const changed = () => row.dispatchEvent(new CustomEvent("track", { bubbles: true }));

  const stopSearch = () => {
    clearTimeout(timer);
    controller?.abort();
    results.hidden = true;
    results.replaceChildren();
  };

  const render = () => {
    const isChosen = Boolean(track.itunesId);
    chosen.hidden = !isChosen;
    manual.hidden = isChosen || !byHand;
    search.hidden = isChosen || byHand;
    remove.hidden = !track.title && !byHand;
    if (isChosen) {
      $("img", chosen).src = track.artworkUrl;
      $("strong", chosen).textContent = track.title;
      $("span", chosen).textContent = [track.artist, track.year].filter(Boolean).join(" · ");
    } else {
      search.value = title.value = track.title;
      artist.value = track.artist;
    }
  };

  const choose = (found) => {
    stopSearch();
    resetTrack(track, { ...found });
    render();
    changed();
    if (onChosen) onChosen();
    else remove.focus({ preventScroll: true });
  };

  const writeByHand = () => {
    stopSearch();
    byHand = true;
    render();
    (title.value ? artist : title).focus();
  };

  const showResults = (tracks, message) => {
    const list = tracks.map((found) => {
      const button = el("button", { type: "button", className: "result" },
        el("img", { src: found.artworkUrl, alt: "", width: 48, height: 48 }),
        el("span", {},
          el("strong", { textContent: found.title }),
          el("span", { textContent: [found.artist, found.year].filter(Boolean).join(" · ") })));
      button.addEventListener("click", () => choose(found));
      return button;
    });
    const byHandButton = el("button", { type: "button", className: "by-hand", textContent: "Saisir à la main" });
    byHandButton.addEventListener("click", writeByHand);
    const foot = el("div", { className: "results-foot" }, byHandButton);
    if (tracks.length) foot.append(el("span", { textContent: "Résultats iTunes" }));
    if (message) list.unshift(el("p", { className: "results-text", textContent: message }));
    results.replaceChildren(...list, foot);
    results.hidden = false;
    // Avec le clavier de l’iPhone ouvert, on remonte la ligne pour laisser voir les propositions.
    const visibleBottom = window.visualViewport ? visualViewport.offsetTop + visualViewport.height : innerHeight;
    if (tracks.length && results.getBoundingClientRect().bottom > visibleBottom) row.scrollIntoView({ block: "start" });
  };

  const runSearch = async () => {
    clearTimeout(timer);
    controller?.abort();
    const term = search.value.trim();
    if (term.length < 2) return stopSearch();
    controller = new AbortController();
    const { signal } = controller;
    if (results.hidden) {
      results.replaceChildren(el("p", { className: "results-text", textContent: "Recherche…" }));
      results.hidden = false;
    }
    try {
      const tracks = await searchTracks(term, signal);
      if (signal.aborted) return;
      showResults(tracks, tracks.length ? "" : "Aucun morceau trouvé. Votre texte est gardé tel quel.");
    } catch {
      if (signal.aborted) return;
      showResults([], "La recherche ne répond pas. Votre texte est gardé tel quel.");
    }
  };

  search.addEventListener("input", () => {
    track.title = search.value.trim();
    remove.hidden = !track.title;
    changed();
    clearTimeout(timer);
    controller?.abort();
    if (track.title.length < 2) stopSearch();
    else timer = setTimeout(runSearch, SEARCH_DELAY);
  });
  search.addEventListener("keydown", (event) => {
    if (event.key === "Enter") runSearch();
    if (event.key === "Escape") stopSearch();
  });
  title.addEventListener("input", () => { track.title = title.value.trim(); changed(); });
  artist.addEventListener("input", () => { track.artist = artist.value.trim(); changed(); });
  title.addEventListener("keydown", (event) => { if (event.key === "Enter") artist.focus(); });
  remove.addEventListener("click", () => {
    stopSearch();
    if (onRemove) return onRemove();
    byHand = false;
    resetTrack(track);
    render();
    changed();
    search.focus({ preventScroll: true });
  });
  row.addEventListener("closeresults", stopSearch);

  render();
  return row;
}

/** Referme les propositions des autres lignes (ou de toutes, sans argument). */
function closeResults(exceptInside) {
  for (const box of $$(".results:not([hidden])")) {
    const row = box.closest(".track");
    if (!exceptInside || !row.contains(exceptInside)) row.dispatchEvent(new CustomEvent("closeresults"));
  }
}

function mountTrackList(box, base) {
  const [object, key] = resolve(base, box.dataset.tracks);
  const tracks = object[key];
  const max = Number(box.dataset.max) || Infinity;
  const rows = el("div");
  const add = el("button", { type: "button", className: "btn-add", textContent: "Ajouter un morceau" });
  const foot = el("div", { className: "track-foot" }, add);
  const counter = el("p", { className: "counter" });
  if ("counter" in box.dataset) foot.append(counter);

  const refresh = () => {
    const filled = tracks.filter((track) => track.title).length;
    add.disabled = filled >= max;
    counter.textContent = `${filled} sur ${max}`;
  };
  const addRow = (track) => {
    const row = trackRow(track, {
      onRemove() {
        tracks.splice(tracks.indexOf(track), 1);
        row.remove();
        ensureEmptyRow();
        refresh();
        add.focus({ preventScroll: true });
      },
      onChosen() {
        ensureEmptyRow();
        focusEmptyRow();
      },
    });
    rows.append(row);
  };
  /** Une ligne vide attend toujours en bas, tant que le maximum n’est pas atteint. */
  const ensureEmptyRow = () => {
    if (tracks.length >= max || tracks.some((track) => !track.title)) return;
    const track = newTrack();
    tracks.push(track);
    addRow(track);
  };
  const focusEmptyRow = () => {
    const row = rows.children[tracks.findIndex((track) => !track.title)];
    if (row) $$("input", row).find((input) => !input.closest("[hidden]"))?.focus();
  };

  tracks.forEach(addRow);
  ensureEmptyRow();
  add.addEventListener("click", () => {
    closeResults();
    ensureEmptyRow();
    focusEmptyRow();
  });
  rows.addEventListener("track", refresh);
  box.append(rows, foot);
  refresh();
}

/* ---------- Liens de playlist ---------- */

const MAX_LINKS = 3;

/** Le partage copie parfois une phrase entière : on n’en garde que l’adresse. */
function extractLink(text) {
  const match = text.match(/https?:\/\/\S+/i);
  return match ? match[0] : text.trim();
}

const looksLikeLink = (text) => /^(https?:\/\/)?[^\s/]+\.[a-z]{2,}([/?]\S*)?$/i.test(text);

function mountPlaylistLinks() {
  const { links } = answers.playlists;
  const list = $("#playlist-links");
  const add = $("#add-playlist-link");

  const newLink = () => {
    const link = { url: "", notes: "" };
    links.push(link);
    return link;
  };
  const refresh = () => {
    add.hidden = links.length >= MAX_LINKS || !links.some((link) => link.url);
    const onlyEmpty = links.length === 1 && !links[0].url && !links[0].notes;
    for (const button of $$("[data-remove]", list)) button.hidden = onlyEmpty;
  };
  const addRow = (link) => {
    const row = $(".track", cloneTemplate("tpl-link"));
    const url = $("[data-url]", row);
    const error = $("[data-link-error]", row);
    const check = () => {
      const wrong = Boolean(link.url) && !looksLikeLink(link.url);
      error.hidden = !wrong;
      if (wrong) url.setAttribute("aria-invalid", "true");
      else url.removeAttribute("aria-invalid");
    };
    mount(row, link);
    url.value = link.url;
    url.addEventListener("input", () => {
      link.url = extractLink(url.value);
      if (!error.hidden) check();
    });
    row.addEventListener("input", refresh);
    url.addEventListener("change", () => {
      url.value = link.url;
      check();
    });
    $("[data-remove]", row).addEventListener("click", () => {
      links.splice(links.indexOf(link), 1);
      row.remove();
      if (!links.length) addRow(newLink());
      refresh();
    });
    list.append(row);
    return row;
  };

  if (!links.length) newLink();
  links.forEach(addRow);
  add.addEventListener("click", () => {
    const row = addRow(newLink());
    refresh();
    $("[data-url]", row).focus();
  });
  refresh();
}

/* ---------- Moments clés ---------- */

function addMoment(moment, removable) {
  const card = $(".card", cloneTemplate("tpl-moment"));
  const title = $("[data-moment-title]", card);
  title.textContent = MOMENT_TITLES[moment.type];
  if (moment.type === "guestOfHonourEntrance") {
    title.dataset.self = "Votre arrivée";
    title.dataset.other = "L’arrivée {de nom}";
  }
  for (const part of $$("[data-only]", card)) {
    if (part.dataset.only !== moment.type) part.remove();
  }
  const remove = $("[data-remove]", card);
  if (removable) {
    remove.addEventListener("click", () => {
      answers.keyMoments.splice(answers.keyMoments.indexOf(moment), 1);
      card.remove();
    });
  } else {
    remove.remove();
  }
  mount(card, moment);
  $("#moments").append(card);
  return card;
}

/* ---------- Profils ---------- */

const MAX_CLUBS = 3;

function mountProfile(section) {
  const profile = answers.profiles[section.dataset.profile];
  section.append(cloneTemplate("tpl-profile"));
  mount(section, profile);

  const list = $("[data-clubs]", section);
  const add = $("[data-add-club]", section);
  const addClub = (club) => {
    const card = $(".card", cloneTemplate("tpl-club"));
    mount(card, club);
    $("[data-remove]", card).addEventListener("click", () => {
      profile.clubs.splice(profile.clubs.indexOf(club), 1);
      card.remove();
      add.disabled = false;
      add.focus({ preventScroll: true });
    });
    list.append(card);
    applyVoice();
    add.disabled = profile.clubs.length >= MAX_CLUBS;
    return card;
  };
  profile.clubs.forEach(addClub);
  add.addEventListener("click", () => {
    const club = newClub();
    profile.clubs.push(club);
    $("[data-bind]", addClub(club)).focus();
  });
}

/* ---------- Anniversaire : « vos » ou « ses » ---------- */

/** Un texte marqué data-self / data-other change selon que la personne fêtée ou un proche répond. */
function applyVoice() {
  if (!IS_BIRTHDAY) return;
  const { firstName, respondent } = answers.birthday;
  const name = firstName || "la personne fêtée";
  for (const node of $$("[data-self]")) {
    node.textContent = (respondent === "relative" ? node.dataset.other : node.dataset.self)
      .replace(/\{nom\}/g, () => name).replace(/\{de nom\}/g, () => withDe(name));
  }
}

function showBirthdayDetails() {
  const { respondent, surprise } = answers.birthday;
  const isRelative = respondent === "relative";
  $("#relative-details").hidden = !isRelative;
  for (const node of $$("[data-surprise]")) node.hidden = !isRelative || surprise !== true;
  applyVoice();
}

function showCeremonyDetails() {
  $("#ceremony-details").hidden = answers.wedding.ceremony.onSite !== true;
}

/* ---------- Navigation ---------- */

const TOTAL_STEPS = 8;
const PAGES = [
  { id: "accueil" },
  { id: INFO_PAGE, step: 1 },
  { id: "moments", step: 2 },
  { id: "incontournables", step: 3 },
  { id: "blacklist", step: 4 },
  ...(IS_BIRTHDAY ? [{ id: "profil-1", step: 5 }] : [{ id: "profil-1", step: 5, done: 4.5 }, { id: "profil-2", step: 5 }]),
  { id: "invites", step: 6 },
  { id: "ambiance", step: 7 },
  { id: "mot-de-la-fin", step: 8 },
  { id: "fin" },
];
let current = 0;
let editing = "";  // page ouverte depuis le récapitulatif avec « Modifier »

const pageIndex = (id) => PAGES.findIndex((page) => page.id === id);

function show(index) {
  closeResults();
  current = index;
  const page = PAGES[index];
  const isCover = page.id === "accueil";
  const isEnd = page.id === "fin";
  if (page.id !== editing) editing = "";

  const names = mainNames();
  answers.profiles.forEach((profile, i) => { profile.name = names[i]; });
  $$("[data-profile-name]").forEach((node, i) => { node.textContent = withDe(names[i]); });
  applyVoice();

  for (const section of $$("[data-page]")) section.hidden = section.dataset.page !== page.id;
  document.body.classList.toggle("on-cover", isCover);
  $("#topbar").hidden = isCover;
  $("#nav").hidden = isCover || isEnd;
  $("#nav [data-prev]").hidden = Boolean(editing);
  $("#nav [data-next]").textContent = editing ? "Retour au récapitulatif" : page.step === TOTAL_STEPS ? "Terminer" : "Suivant";

  const done = isCover ? 0 : isEnd ? TOTAL_STEPS : page.done ?? page.step;
  const text = isEnd ? "Récapitulatif" : `Étape ${page.step} sur ${TOTAL_STEPS}`;
  $("#progress-text").textContent = isCover ? "" : text;
  $("#progress-fill").style.width = `${(done / TOTAL_STEPS) * 100}%`;
  $("#progress").setAttribute("aria-valuenow", done);
  $("#progress").setAttribute("aria-valuetext", text);

  if (isCover) showCover();
  if (isEnd) {
    saveDraft();  // une correction faite à l’instant doit compter : la page propose alors de renvoyer
    showEnd();
  }
  window.scrollTo(0, 0);
}

/** Chaque page a son entrée dans l’historique : le geste « retour » de l’iPhone revient d’une étape. */
function goTo(index) {
  history.pushState(null, "", `#${PAGES[index].id}`);
  show(index);
  pushAnswers();
  $(`[data-page="${PAGES[index].id}"] h1`).focus({ preventScroll: true });
}

/** Sans prénoms ni date (page rechargée, lien direct), on ne va pas plus loin que la première étape. */
function showFromAddress() {
  const wanted = Math.max(0, pageIndex(location.hash.slice(1)));
  const limit = pageIndex(INFO_PAGE);
  const allowed = wanted > limit && findInfoErrors().length ? 0 : wanted;
  if (allowed !== wanted) history.replaceState(null, "", `#${PAGES[allowed].id}`);
  show(allowed);
}

/* ---------- Prénoms et date obligatoires ---------- */

function today() {
  const now = new Date();
  const pad = (number) => String(number).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function findInfoErrors() {
  const names = mainNames();
  const date = mainDate();
  const errors = [];
  const nameInputs = $$("#names-field input");
  const missing = nameInputs.filter((_, i) => !names[i]);
  if (missing.length) {
    errors.push({ box: "#names-error", inputs: missing, text: missing.length === 2 ? "Indiquez vos deux prénoms." : IS_BIRTHDAY ? "Indiquez le prénom." : "Il manque un prénom." });
  }
  if (!date) errors.push({ box: "#date-error", inputs: [$("#date")], text: IS_BIRTHDAY ? "Indiquez la date de la fête." : "Indiquez la date du mariage." });
  // La date du jour est refusée aussi : Safari l'inscrit tout seul dès qu'on touche la case.
  else if (date <= today()) errors.push({ box: "#date-error", inputs: [$("#date")], text: "Choisissez une date à venir." });
  return errors;
}

function showInfoErrors(errors) {
  for (const input of [...$$("#names-field input"), $("#date")]) input.removeAttribute("aria-invalid");
  for (const id of ["#names-error", "#date-error"]) $(id).hidden = true;
  for (const { box, inputs, text } of errors) {
    $(box).textContent = text;
    $(box).hidden = false;
    inputs.forEach((input) => input.setAttribute("aria-invalid", "true"));
  }
}

function next() {
  if (PAGES[current].id === INFO_PAGE) {
    const errors = findInfoErrors();
    showInfoErrors(errors);
    if (errors.length) {
      const input = errors[0].inputs[0];
      input.focus({ preventScroll: true });
      input.scrollIntoView({ block: "center" });
      return;
    }
  }
  if (!editing) {
    goTo(current + 1);
    return;
  }
  // Retour au récapitulatif, à l’endroit que l’on vient de modifier.
  const edited = editing;
  goTo(pageIndex("fin"));
  $(`[data-recap="${edited}"]`).scrollIntoView();
}

/* ---------- Brouillon gardé dans le navigateur ---------- */

// Un brouillon par lien (?id=...).
const EVENT_ID = new URLSearchParams(location.search).get("id") || "";
const DRAFT_KEY = `dixit-formulaire:${EVENT_ID || (IS_BIRTHDAY ? "sans-id-anniversaire" : "sans-id")}`;
const DRAFT_DELAY = 400;
const BLANK_ANSWERS = JSON.stringify(answers);

// Section enregistrée → endroit dans les réponses. Même liste dans google/Code.gs.
const SECTIONS = {
  ...(IS_BIRTHDAY ? { "fete": "birthday", "animations": "animations" } : { "mariage": "wedding" }),
  "moments": "keyMoments",
  "incontournables": "playlists",
  "blacklist": "blacklist",
  "profil-1": "profiles.0",
  ...(!IS_BIRTHDAY && { "profil-2": "profiles.1" }),
  "invites": "guests",
  "ambiance": "mood",
  "mot-de-la-fin": "finalNotes",
};

const draft = {
  exists: false,        // des réponses ont déjà été gardées, ici ou chez Google
  page: undefined,      // dernière étape vue
  dirty: new Set(),     // sections modifiées, pas encore transmises à Google
  submittedAt: null,    // dernier envoi à Julien
  changed: false,       // modifié depuis cet envoi
};
const savedTexts = {};  // section → texte connu au dernier enregistrement
let draftTimer = 0;
let draftStopped = false;

/** Recopie les réponses enregistrées, sans jamais perdre une clé attendue par la page. */
function merge(target, saved) {
  for (const key of Object.keys(target)) {
    const expected = target[key];
    const value = saved?.[key];
    if (value === undefined || value === null) continue;
    if (Array.isArray(expected)) {
      if (Array.isArray(value)) target[key] = value;
    } else if (expected !== null && typeof expected === "object") {
      merge(expected, value);
    } else if (expected === null || typeof expected === typeof value) {
      target[key] = value;
    }
  }
  return target;
}

/** Remplace les réponses de la page. On prépare une copie : si « saved » est abîmé, rien ne change. */
function restoreAnswers(saved) {
  const copy = merge(JSON.parse(BLANK_ANSWERS), saved);
  copy.keyMoments = copy.keyMoments
    .filter((moment) => moment?.type in MOMENT_TITLES)
    .map((moment) => ({ ...merge(newMoment(moment.type), moment), track: { ...newTrack(), ...moment.track } }));
  copy.profiles = answers.profiles.map((_, i) => {
    const profile = merge(newProfile(), copy.profiles[i]);
    if (IS_BIRTHDAY) profile.memory.track = { ...newTrack(), ...copy.profiles[i]?.memory?.track };
    return profile;
  });
  for (const profile of copy.profiles) profile.clubs = profile.clubs.map((club) => merge(newClub(), club));
  Object.assign(answers, copy);
}

function loadDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (saved?.answers?.version !== answers.version) return;
    restoreAnswers(saved.answers);
    draft.exists = true;
    draft.page = saved.page;
    draft.dirty = new Set((saved.dirty || Object.keys(SECTIONS)).filter((name) => name in SECTIONS));
    draft.submittedAt = saved.submittedAt || null;
    draft.changed = Boolean(saved.changed);
  } catch {
    // Stockage bloqué ou brouillon illisible : on repart d’un formulaire vide.
  }
}

function sectionText(name) {
  const [object, key] = resolve(answers, SECTIONS[name]);
  // Le prénom d’un profil est recopié depuis l’étape 1 : ce n’est pas une réponse de cette section.
  return JSON.stringify(object === answers.profiles ? { ...object[key], name: "" } : object[key]);
}

function rememberSections() {
  for (const name of Object.keys(SECTIONS)) savedTexts[name] = sectionText(name);
}

function writeDraft() {
  const { page, dirty, submittedAt, changed } = draft;
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      savedAt: new Date().toISOString(), page, dirty: [...dirty], submittedAt, changed, answers,
    }));
    draft.exists = true;
    showStatus("Réponses gardées sur cet appareil.");
  } catch {
    showStatus("Ce navigateur ne peut pas garder vos réponses\u00a0: ne fermez pas la page avant la fin.");
  }
}

function showStatus(text) {
  $("#draft-status").textContent = isConnected() && !draft.dirty.size ? "Réponses enregistrées." : text;
}

function saveDraft() {
  clearTimeout(draftTimer);
  if (draftStopped) return;
  let modified = false;
  for (const name of Object.keys(SECTIONS)) {
    const text = sectionText(name);
    if (text === savedTexts[name]) continue;
    savedTexts[name] = text;
    draft.dirty.add(name);
    draft.changed = Boolean(draft.submittedAt);
    modified = true;
  }
  const page = PAGES[current].id === "accueil" ? draft.page : PAGES[current].id;
  if (!modified && (!draft.exists || page === draft.page)) return;
  draft.page = page;
  writeDraft();
}

function scheduleSave() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft, DRAFT_DELAY);
}

/* ---------- Échanges avec Google (voir google/Code.gs) ---------- */

const LOAD_TIMEOUT = 15000;
const SAVE_TIMEOUT = 30000;
const SUBMIT_TIMEOUT = 60000;
let linkUnknown = false;
let loadFailed = false;
let pushing = null;

const isConnected = () => Boolean(GOOGLE_URL && EVENT_ID && !linkUnknown);

async function callGoogle(action, data, { timeout, keepalive = false }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    // text/plain : Apps Script ne sait pas répondre à la vérification qu’un navigateur ferait pour du JSON.
    const response = await fetch(GOOGLE_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, id: EVENT_ID, ...data }),
      credentials: "omit",
      keepalive,
      signal: controller.signal,
    });
    const reply = await response.json();
    if (!reply.ok) throw Object.assign(new Error(`Google : ${reply.error}`), { code: reply.error });
    return reply;
  } finally {
    clearTimeout(timer);
  }
}

/** À l’ouverture : récupère ce qui a été rempli sur un autre téléphone, sans toucher aux sections modifiées ici. */
async function pullAnswers() {
  try {
    const reply = await callGoogle("load", {}, { timeout: LOAD_TIMEOUT });
    const latest = JSON.parse(JSON.stringify(answers));
    for (const [name, data] of Object.entries(reply.sections)) {
      if (!(name in SECTIONS) || draft.dirty.has(name)) continue;
      const [object, key] = resolve(latest, SECTIONS[name]);
      object[key] = data;
      draft.exists = true;
    }
    if (!reply.sections[INFO_PAGE] && !mainNames().some(Boolean) && !mainDate()) {
      const { partnerNames, date } = reply.prefill;
      if (IS_BIRTHDAY) Object.assign(latest.birthday, { firstName: partnerNames[0], date });
      else Object.assign(latest.wedding, { partnerNames, date });
    }
    restoreAnswers(latest);
    draft.submittedAt = reply.submittedAt;
    draft.changed = Boolean(reply.submittedAt) && (reply.changedSinceSubmit || draft.dirty.size > 0);
  } catch (error) {
    if (error.code === "unknown") linkUnknown = true;
    else loadFailed = true;
  }
}

function collectSections(names) {
  return Object.fromEntries([...names].map((name) => [name, JSON.parse(savedTexts[name])]));
}

/** Une section modifiée pendant l’échange reste à transmettre. */
function markSent(sent) {
  for (const [name, text] of Object.entries(sent)) {
    if (savedTexts[name] === text) draft.dirty.delete(name);
  }
  writeDraft();
}

/** Transmet le brouillon à Google. En cas d’échec, les sections restent marquées et repartiront plus tard. */
function pushAnswers(leaving = false) {
  saveDraft();
  if (!isConnected() || !draft.dirty.size || (pushing && !leaving)) return;
  const sent = Object.fromEntries([...draft.dirty].map((name) => [name, savedTexts[name]]));
  pushing = callGoogle("save", { sections: collectSections(draft.dirty) }, { timeout: SAVE_TIMEOUT, keepalive: leaving })
    .then(() => { markSent(sent); return true; })
    .catch((error) => { console.warn(error); return false; })
    .then((done) => {
      pushing = null;
      if (done) pushAnswers();  // ce qui a été rempli pendant l’échange
    });
}

/* ---------- Envoi à Julien ---------- */

async function submitAnswers() {
  const button = $("#send");
  button.disabled = true;
  button.textContent = "Envoi en cours…";
  $("#send-error").hidden = true;
  await pushing;
  saveDraft();
  const sent = Object.fromEntries([...draft.dirty].map((name) => [name, savedTexts[name]]));
  try {
    const reply = await callGoogle("submit", {
      sections: collectSections(draft.dirty),
      fallback: collectSections(Object.keys(SECTIONS)),
    }, { timeout: SUBMIT_TIMEOUT });
    draft.submittedAt = reply.submittedAt;
    draft.changed = false;
    markSent(sent);
    showEnd();
    $("#end-title").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } catch (error) {
    showEnd();
    $("#send-error").textContent = {
      unknown: "Ce lien n’est pas reconnu. Rouvrez celui que je vous ai envoyé, ou prévenez-moi.",
      incomplete: IS_BIRTHDAY
        ? "Il manque le prénom ou la date de la fête, à la première étape."
        : "Il manque vos prénoms ou la date du mariage, à la première étape.",
    }[error.code] || "L’envoi n’a pas abouti. Vos réponses ne sont pas perdues\u00a0: vérifiez votre connexion, puis réessayez.";
    $("#send-error").hidden = false;
  }
}

/** Toutes les réponses, page par page, avec un bouton pour corriger chacune. */
function showRecap() {
  $("#recap").replaceChildren(...summarize(answers).map(({ page, title, lines }) => {
    const edit = el("button", { type: "button", className: "recap-edit", textContent: "Modifier" });
    edit.setAttribute("aria-label", `Modifier : ${title}`);
    edit.addEventListener("click", () => {
      editing = page;
      goTo(pageIndex(page));
    });
    const block = el("section", { className: "recap-block" }, el("h2", { textContent: title }), edit);
    block.dataset.recap = page;
    if (lines.length) {
      block.append(el("dl", {}, ...lines.map(({ label, items }) => el("div", {},
        el("dt", { textContent: label }), ...items.map((item) => el("dd", { textContent: item }))))));
    } else {
      block.append(el("p", { className: "recap-empty", textContent: "Pas de réponse, et ce n’est pas grave." }));
    }
    return block;
  }));
}

/** La dernière page : à envoyer, envoyé, ou modifié depuis l’envoi. */
function showEnd() {
  const names = readerNames();
  const thanks = names ? `merci ${names}` : "merci";
  const sent = isConnected() && draft.submittedAt && !draft.changed;
  const button = $("#send");
  let title = "Avant d’envoyer";
  let text = `${capitalize(thanks)}. Relisez vos réponses, corrigez ce que vous voulez, puis envoyez-les-moi en bas de la page.`;
  if (sent) {
    title = `C’est envoyé, ${thanks}`;
    text = "J’ai bien reçu vos réponses. Vous pouvez encore les modifier et me les renvoyer avec ce même lien.";
  } else if (isConnected() && draft.submittedAt) {
    title = "Des réponses ont changé";
    text = "Vos réponses ont été modifiées depuis votre dernier envoi. Renvoyez-les, en bas de la page, pour que je reçoive la bonne version.";
  } else if (!isConnected()) {
    title = capitalize(thanks);
    text = GOOGLE_URL
      ? "Ce lien n’est pas complet, vos réponses ne peuvent donc pas m’être envoyées. Rouvrez celui que vous avez reçu, ou prévenez-moi."
      : "Version d’essai\u00a0: l’envoi n’est pas encore branché. Vos réponses sont gardées sur cet appareil, mais elles ne m’ont pas été transmises.";
  }
  $("#end-title").textContent = title;
  $("#end-text").textContent = text;
  $("#send-error").hidden = true;
  button.hidden = !isConnected() || sent;
  button.disabled = false;
  button.textContent = draft.submittedAt ? "Renvoyer mes réponses" : "Envoyer mes réponses";
  showRecap();
}

/* ---------- Accueil ---------- */

/** L’accueil change quand des réponses sont déjà gardées, ou quand Google ne répond pas. */
function showCover() {
  const names = readerNames();
  const known = draft.exists;
  $("#cover-title").textContent = !known ? (IS_BIRTHDAY ? "Un anniversaire en musique" : "Votre mariage en musique") : names ? `Vous revoilà, ${names}` : "Vous revoilà";
  $("#cover-loading").hidden = true;
  $("#cover-problem").hidden = !loadFailed && !linkUnknown;
  $("#cover-problem-text").textContent = linkUnknown
    ? "Ce lien n’est pas reconnu. Rouvrez celui que je vous ai envoyé, ou prévenez-moi."
    : "La connexion ne passe pas\u00a0: impossible de vérifier si vous avez déjà répondu.";
  $("#retry").hidden = linkUnknown;
  // Sans connexion ni brouillon, commencer à zéro risquerait de recouvrir des réponses déjà données.
  $("#cover-new").hidden = known || loadFailed || linkUnknown;
  $("#cover-back").hidden = !known || linkUnknown;
  // Une fois chez Google, les réponses sont communes aux deux mariés : pas d’effacement d’un seul geste.
  $("#restart").hidden = Boolean(GOOGLE_URL && EVENT_ID);
  $("#restart-confirm").hidden = true;
}

function askRestart(asking) {
  $("#restart-confirm").hidden = !asking;
  $("#restart").hidden = asking;
}

function resume() {
  const wanted = Math.max(pageIndex(INFO_PAGE), pageIndex(draft.page));
  goTo(findInfoErrors().length ? pageIndex(INFO_PAGE) : wanted);
}

function restart() {
  draftStopped = true;
  clearTimeout(draftTimer);
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Rien à effacer si le stockage est bloqué.
  }
  history.replaceState(null, "", location.pathname + location.search);
  location.reload();
}

/* ---------- Démarrage ---------- */

function mountForm() {
  mount($("#form"), answers);
  answers.keyMoments.forEach((moment) => addMoment(moment, !FIXED_MOMENTS.includes(moment.type)));
  $$("[data-profile]").forEach(mountProfile);
  mountPlaylistLinks();

  $$("[data-next]").forEach((button) => button.addEventListener("click", next));
  $("[data-prev]").addEventListener("click", () => goTo(current - 1));
  $("#send").addEventListener("click", submitAnswers);
  $$("[data-add-moment]").forEach((button) => button.addEventListener("click", () => {
    const moment = newMoment(button.dataset.addMoment);
    answers.keyMoments.push(moment);
    $("input", addMoment(moment, true)).focus();
  }));
  const infoPage = $(`[data-page="${INFO_PAGE}"]`);
  const showDetails = IS_BIRTHDAY ? showBirthdayDetails : showCeremonyDetails;
  infoPage.addEventListener("choice", showDetails);
  showDetails();
  infoPage.addEventListener("input", () => {
    applyVoice();
    // Une erreur affichée disparaît dès qu’elle est corrigée.
    if ($("[aria-invalid]", infoPage)) showInfoErrors(findInfoErrors());
  });
  document.addEventListener("focusin", (event) => closeResults(event.target));
  $("#form").addEventListener("submit", (event) => event.preventDefault());
  window.addEventListener("popstate", showFromAddress);

  $("#resume").addEventListener("click", resume);
  $("#restart").addEventListener("click", () => askRestart(true));
  $("#restart-cancel").addEventListener("click", () => askRestart(false));
  $("#restart-yes").addEventListener("click", restart);

  rememberSections();
  for (const type of ["input", "change", "click"]) $("#form").addEventListener(type, scheduleSave);
  // L’iPhone peut fermer la page sans prévenir dès qu’on change d’application.
  document.addEventListener("visibilitychange", () => { if (document.hidden) pushAnswers(true); });
  window.addEventListener("pagehide", saveDraft);
  window.addEventListener("online", () => pushAnswers());
}

async function start() {
  $("#retry").addEventListener("click", () => location.reload());
  loadDraft();
  if (isConnected()) {
    document.body.classList.add("on-cover");
    $('[data-page="accueil"]').hidden = false;
    await pullAnswers();
  }
  mountForm();
  if (draft.exists) showStatus("Réponses gardées sur cet appareil.");
  // Lien inconnu, ou connexion absente sans rien sur l’appareil : l’accueil explique quoi faire.
  if (linkUnknown || (loadFailed && !draft.exists)) history.replaceState(null, "", location.pathname + location.search);
  showFromAddress();
  pushAnswers();
}

start();
