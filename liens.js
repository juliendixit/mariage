"use strict";

/*
 * Page privée de Julien, son centre global : la liste des fêtes, puis pour chacune les étapes, la fiche du client et le
 * contrat (suivi.js, contrat.js), les réponses, le portrait musical, la playlist, les titres à récupérer, le lien du
 * formulaire, le texte pour Claude (prompt.js) et la suppression.
 * Son code secret est à la fin de l'adresse, après le « # » : cette partie n'est jamais transmise à l'hébergeur.
 * Il ne suffit pas : Google demande aussi le code personnel à 6 chiffres.
 */
const $ = (selector) => document.querySelector(selector);
const KEY = location.hash.slice(1);
const REPLY_TIMEOUT = 30000;
const PIN_MEMORY = "dixit-code";
const PIN_ERRORS = ["pin", "noPin", "wrongPin", "locked"];
const AWAY_LIMIT = 30 * 60 * 1000;  // au-delà, le code personnel est redemandé
let pin = "";
try { pin = sessionStorage.getItem(PIN_MEMORY) || ""; } catch (error) { /* mémoire refusée : le code sera redemandé */ }

function el(tag, properties = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children.filter((child) => child !== null && child !== ""));
  return node;
}

async function callGoogle(action, data = {}, timeout = REPLY_TIMEOUT) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(GOOGLE_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, key: KEY, pin, ...data }),
      credentials: "omit",
      signal: controller.signal,
    });
    const reply = await response.json();
    if (!reply.ok) throw Object.assign(new Error(`Google : ${reply.error}`), { code: reply.error });
    return reply;
  } finally {
    clearTimeout(timer);
  }
}

const isoDay = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((part) => String(part).padStart(2, "0")).join("-");
const today = () => isoDay(new Date());
const plural = (count, word) => `${count} ${word}${count > 1 ? "s" : ""}`;
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** « Nina et Marius », ou « Anniversaire de Léa » */
const titleOf = ({ eventType, partnerNames }) => (eventType === "birthday"
  ? `Anniversaire ${withDe(partnerNames[0])}`
  : partnerNames.join(" et "));

function countdown(date) {
  const days = Math.round((Date.parse(date) - Date.parse(today())) / 86400000);
  if (Number.isNaN(days)) return "";
  if (days < 0) return "Fête passée";
  return ["Aujourd’hui", "Demain"][days] || `Dans ${days} jours`;
}

/* ---------- Navigation ---------- */

let parties = [];
const details = new Map();  // code d'une fête → promesse de ses réponses et de sa playlist
const partyOf = (id) => parties.find((party) => party.id === id);

/** Les pages d'une fête : titre et phrase du haut, puis contenu. */
const DETAILS = {
  answers: ["Les réponses", "Tout ce qui a été rempli dans le formulaire.", drawAnswers],
  portrait: ["Le portrait musical", "Ce que les réponses racontent.", drawPortrait],
  tracks: ["La playlist", "Touchez un moment pour voir ses titres. L’étoile marque les titres demandés.", drawTracks],
  missing: ["À récupérer", "Cochez au fur et à mesure.", drawMissing],
  client: ["La fiche client", "Tout s’enregistre au fur et à mesure.", (...args) => drawClient(...args)],
  contract: ["Le contrat", "Il se remplit avec la fiche client.", (...args) => drawContract(...args)],
};

/** L'adresse ne change jamais (elle contient le code) : l'historique du téléphone retient seulement la page affichée. */
function go(view, id = null, { replace = false, parent = history.state } = {}) {
  const from = parent && { view: parent.view, id: parent.id };
  history[replace ? "replaceState" : "pushState"]({ view, id, from }, "");
  render();
}

function render() {
  const { view, id, from } = history.state;
  const party = id && partyOf(id);
  if (id && !party) return goHome();
  const shown = DETAILS[view] ? "detail" : ["site", "infos"].includes(view) ? "ready" : view;
  for (const section of document.querySelectorAll("[data-view]")) section.hidden = section.id !== shown;
  if (view !== "home") $("#deleted").hidden = true;
  $("#back").hidden = !from;
  if (from) $("#back").textContent = from.id && from.id === id ? titleOf(party) : "Mes fêtes";
  $("#corner").textContent = party ? countdown(party.date) : "Mes fêtes";
  if (view === "home") drawHome();
  if (view === "pin") drawPin();
  if (view === "party") drawParty(party);
  if (view === "ready") drawReady(party);
  if (view === "site") drawSite(party);
  if (view === "infos") drawInfoLink(party);
  if (view === "prompt-view") drawPrompt(party);
  if (DETAILS[view]) drawDetail(view, party);
  scrollTo(0, 0);
  const title = $(`#${shown} h1`);
  if (title) title.focus({ preventScroll: true });
}

const goHome = () => go("home", null, { replace: true, parent: null });

/* ---------- Vos fêtes ---------- */

function stateOf(party) {
  const { submittedAt, playlist, date } = party;
  if (balanceDue(party)) return ["Solde à recevoir", ""];
  if (date < today()) return ["Passée", "tag-wait"];
  const next = nextStep(party);  // suivi.js : ce qui reste à faire avec le client, ou null
  if (next) return next;
  if (!submittedAt) return ["En attente", "tag-wait"];
  if (!playlist) return ["Playlist à faire", ""];
  if (submittedAt > playlist.updatedAt) return ["Réponses modifiées", ""];
  if (playlist.missing) return [playlist.missing > 1 ? `${playlist.missing} titres manquants` : "1 titre manquant", ""];
  if (playlist.check) return [`${playlist.check} à vérifier`, ""];
  return ["Prête", "tag-done"];
}

function setParties(list) {
  const past = (party) => party.date < today();
  parties = list.sort((a, b) => past(a) - past(b) || a.date.localeCompare(b.date));
}

function drawHome() {
  $("#parties").replaceChildren(...parties.map((party) => {
    const [text, tone] = stateOf(party);
    return el("li", {}, el("button", { type: "button", onclick: () => go("party", party.id) },
      el("span", { className: "party-text" }, el("strong", { textContent: titleOf(party) }), el("span", { textContent: frenchDate(party.date) })),
      el("span", { className: `tag ${tone}`, textContent: text })));
  }));
}

async function loadParties() {
  $("#list-text").hidden = parties.length > 0;
  $("#list-text").textContent = "Chargement…";
  $("#retry").hidden = true;
  try {
    setParties((await callGoogle("list")).weddings);
    $("#list-text").textContent = "Aucune pour l’instant.";
    $("#list-text").hidden = parties.length > 0;
    if (history.state.view === "home") drawHome();
  } catch (error) {
    if (refused(error)) return;
    console.warn(error);
    $("#list-text").hidden = false;
    $("#list-text").textContent = "La connexion ne passe pas.";
    $("#retry").hidden = false;
  }
}

/** Mauvaise adresse, ou code personnel à donner : on change de page et on arrête là. */
function refused(error) {
  if (error.code !== "forbidden" && !PIN_ERRORS.includes(error.code)) return false;
  if (error.code !== "forbidden") pinProblem = error.code;
  go(error.code === "forbidden" ? "private" : "pin", null, { replace: true, parent: null });
  return true;
}

let leftAt = 0;

/** Ouverte depuis l'écran d'accueil, la page peut rester en mémoire des jours : au retour, on relit tout. */
function refresh() {
  if (document.hidden) leftAt = Date.now();
  if (document.hidden || !KEY || ["private", "pin"].includes(history.state.view)) return;
  if (leftAt && Date.now() - leftAt > AWAY_LIMIT) return lockPage();
  details.clear();
  loadParties();
}

/* ---------- Une fête ---------- */

function drawParty(party) {
  const { submittedAt, playlist } = party;
  const door = (view, title, text) => el("button", { type: "button", className: "door", onclick: () => go(view, party.id) },
    el("strong", { textContent: title }), el("span", { textContent: text }));
  const left = playlist && [playlist.missing && plural(playlist.missing, "manquant"), playlist.check && `${playlist.check} à vérifier`]
    .filter(Boolean).join(", ");

  $("#party-title").textContent = titleOf(party);
  $("#party-date").textContent = capital(frenchDate(party.date));
  drawSteps(party, left);
  $("#client-doors").replaceChildren(
    door("client", "La fiche client", moneyLine(party) || "Coordonnées, lieux et prix"),
    door("site", "Envoyer mon site", "Le message est prêt"),
    ...(party.eventType === "birthday" ? [] : [door("infos", "Le questionnaire du contrat", "Les mariés remplissent leurs informations"), door("contract", "Le contrat", "Le relire, l’envoyer, ranger le contrat signé")]),
  );
  $("#party-changed").hidden = !playlist || !submittedAt || submittedAt <= playlist.updatedAt;
  $("#doors").replaceChildren(
    ...(submittedAt ? [door("answers", "Les réponses", "Lieu, horaires, moments, blacklist")] : []),
    ...(playlist ? [
      door("portrait", "Le portrait musical", "Les années, les boîtes, les goûts"),
      door("tracks", "La playlist", `${plural(playlist.tracks, "titre")}, moment par moment`),
      door("missing", "À récupérer", left || "Rien ne manque"),
    ] : []),
    ...(submittedAt ? [door("prompt-view", playlist ? "Refaire la playlist" : "Préparer la playlist", "Le texte à coller dans Claude")] : []),
    door("ready", "Le lien du formulaire", "Pour l’envoyer ou le renvoyer"),
  );
  $("#delete-zone").replaceChildren(el("button", {
    type: "button", className: "delete", textContent: "Supprimer cette fête", onclick: () => askDelete(party),
  }));
}

function askDelete(party) {
  const names = titleOf(party);
  const question = el("p", { textContent: `Supprimer ${names.replace(/^Anniversaire/, "l’anniversaire")} ?`, tabIndex: -1 });
  const error = el("p", { className: "error" });
  error.setAttribute("role", "alert");
  const yes = el("button", { type: "button", className: "btn btn-danger", textContent: "Oui, supprimer" });
  const no = el("button", { type: "button", className: "btn btn-plain", textContent: "Non, garder", onclick: () => drawParty(party) });
  yes.addEventListener("click", async () => {
    yes.disabled = no.disabled = true;
    yes.textContent = "Suppression en cours…";
    error.textContent = "";
    try {
      setParties((await callGoogle("delete", { id: party.id })).weddings);
      details.delete(party.id);
      $("#deleted").textContent = `${names} : c’est supprimé.`
        + (party.submittedAt ? " Pensez à supprimer aussi les e-mails de réponses dans votre boîte." : "");
      $("#deleted").hidden = false;
      goHome();
    } catch (problem) {
      console.warn(problem);
      yes.disabled = no.disabled = false;
      yes.textContent = "Oui, supprimer";
      error.textContent = "La connexion ne passe pas. Réessayez.";
    }
  });
  $("#delete-zone").replaceChildren(el("div", { className: "delete-box" }, question,
    el("p", { textContent: "Le lien ne marchera plus. La fiche client, les réponses et la playlist seront effacées. Un contrat signé reste dans votre Google Drive." }), error, yes, no));
  question.focus();
}

/* ---------- Les pages d'une fête ---------- */

function loadDetail(party) {
  if (!details.has(party.id)) {
    const reply = callGoogle("party", { id: party.id });
    details.set(party.id, reply);
    reply.catch(() => details.delete(party.id));  // une panne ne doit pas être retenue
  }
  return details.get(party.id);
}

/** Affiche « Chargement… » puis le contenu, si Julien n'a pas changé de page entre-temps. */
async function withDetail(party, text, retry, draw) {
  const { view } = history.state;
  text.hidden = false;
  text.textContent = "Chargement…";
  retry.hidden = true;
  try {
    const detail = await loadDetail(party);
    if (history.state.view !== view || history.state.id !== party.id) return;
    text.hidden = true;
    draw(detail);
  } catch (error) {
    console.warn(error);
    text.textContent = "La connexion ne passe pas.";
    retry.hidden = false;
  }
}

function drawDetail(view, party) {
  const [title, lead, draw] = DETAILS[view];
  $("#detail-title").textContent = title;
  $("#detail-lead").textContent = lead;
  $("#detail-content").replaceChildren();
  $("#detail-retry").onclick = () => drawDetail(view, party);
  withDetail(party, $("#detail-text"), $("#detail-retry"),
    (detail) => $("#detail-content").replaceChildren(...draw(detail, party)));
}

function drawAnswers({ sections, changedSinceSubmit }, party) {
  return [
    ...(changedSinceSubmit ? [el("p", { className: "notice", textContent: "Des réponses ont été changées sans être renvoyées. Vous voyez la dernière version." })] : []),
    ...summarizeParty(party, sections).blocks.map(({ title, lines }) => el("section", { className: "recap-block recap" },
      el("h2", { textContent: title }),
      el("dl", {}, ...lines.map(({ label, items }) => el("div", {},
        el("dt", { textContent: label }), ...items.map((item) => el("dd", { textContent: item }))))))),
  ];
}

function drawPortrait({ playlist }) {
  return playlist.portrait.map(({ label, text }) => el("section", { className: "trait" },
    el("h2", { textContent: label }), el("p", { textContent: text })));
}

/** Même calcul que trackKey_ dans google/Code.gs. */
const trackKey = (track) => `${track.artist}|${track.title}`;
const credits = ({ artist, year }) => [artist, year].filter(Boolean).join(" · ");
const duration = (minutes) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`);

function drawTracks({ playlist }) {
  const stateTag = (track) => {
    if (track.state === "have") return null;
    if (playlist.got.includes(trackKey(track))) return el("span", { className: "tag tag-done", textContent: "Récupéré" });
    return el("span", { className: "tag", textContent: track.state === "missing" ? "Manque" : "À vérifier" });
  };
  return playlist.moments.map(({ title, minutes, tracks }) => el("details", { className: "moment" },
    el("summary", {}, el("strong", { textContent: title }),
      el("span", { textContent: [plural(tracks.length, "titre"), minutes && duration(minutes)].filter(Boolean).join(" · ") })),
    el("ol", {}, ...tracks.map((track) => el("li", { className: track.must ? "must" : "" },
      el("div", {}, el("strong", { textContent: track.title }), el("span", { textContent: credits(track) }),
        track.reason ? el("span", { className: "reason", textContent: track.reason }) : null),
      stateTag(track))))));
}

function drawMissing({ playlist }, party) {
  const tracks = playlist.moments.filter((moment) => !moment.spare)
    .flatMap((moment) => moment.tracks.map((track) => ({ ...track, moment: moment.title })));
  const error = el("p", { className: "error" });
  error.setAttribute("role", "alert");

  const line = (track) => {
    const key = trackKey(track);
    const box = el("input", { type: "checkbox", checked: playlist.got.includes(key) });
    box.addEventListener("change", async () => {
      box.disabled = true;
      error.textContent = "";
      const got = box.checked;
      try {
        const reply = await callGoogle("gotTrack", { id: party.id, track: key, got });
        (partyOf(party.id) || party).playlist = reply.playlist;
        playlist.got = playlist.got.filter((other) => other !== key).concat(got ? [key] : []);
      } catch (problem) {
        console.warn(problem);
        box.checked = !got;
        error.textContent = `« ${track.title} » n’a pas été enregistré : la connexion ne passe pas. Réessayez.`;
      } finally {
        box.disabled = false;
      }
    });
    return el("label", { className: "got" }, box, el("span", {},
      el("strong", { textContent: track.title }), el("span", { textContent: `${credits(track)} · ${track.moment}` }),
      track.note ? el("span", { className: "reason", textContent: track.note }) : null));
  };
  const group = (state, title) => {
    const found = tracks.filter((track) => track.state === state).sort((a, b) => Boolean(b.must) - Boolean(a.must));
    return found.length ? [el("h2", { textContent: title }), ...found.map(line)] : [];
  };
  const content = [...group("missing", "Les titres manquants"), ...group("check", "Les versions à vérifier")];
  const notes = playlist.notes || [];
  return [
    error,
    ...(content.length ? content : [el("p", { textContent: "Rien ne manque : tous les titres sont dans Musique." })]),
    ...(notes.length ? [el("h2", { textContent: "Bon à savoir" }), ...notes.map((note) => el("p", { className: "note", textContent: note }))] : []),
  ];
}

/* ---------- Message prêt et texte pour Claude ---------- */

function drawReady(party) {
  const names = party.partnerNames.join(" et ");
  const isBirthday = party.eventType === "birthday";
  const event = isBirthday ? `l’anniversaire ${withDe(names)}` : "votre mariage";
  $("#ready-title").textContent = `Le lien ${isBirthday ? `pour ${event}` : withDe(names)} est prêt`;
  $("#message").value = `Bonjour${isBirthday ? "" : ` ${names}`},

Pour préparer la musique de ${event}, voici votre formulaire personnel :
${party.link}

Vous pouvez le remplir sur votre téléphone, en plusieurs fois${isBirthday ? "" : ", et chacun de votre côté avec ce même lien"}. À la fin, pensez à toucher « Envoyer mes réponses ». L’idéal serait de me l’envoyer un mois avant ${isBirthday ? "la fête" : "le mariage"}.

Ce lien est personnel, merci de ne pas le partager.

Julien, Dixit Music`;
  $("#copy").textContent = "Copier le message";
}

/** Le site de présentation, à envoyer à qui le demande : même écran que le lien d'un formulaire. */
const SITE_MESSAGE = `Bonjour,

Voici mon site, pour découvrir qui je suis et comment je travaille :
https://juliendixit.github.io/

N’hésitez pas si vous avez la moindre question.

Julien, Dixit Music`;

function drawSite(party) {
  $("#ready-title").textContent = "Envoyer mon site";
  $("#message").value = party && party.eventType === "wedding"
    ? SITE_MESSAGE.replace("Bonjour,", `Bonjour ${party.partnerNames.join(" et ")},`) : SITE_MESSAGE;
  $("#copy").textContent = "Copier le message";
}

async function drawPrompt(party) {
  const button = $("#copy-prompt");
  const field = $("#prompt");
  field.value = "Chargement…";
  button.textContent = "Copier le texte";
  button.disabled = true;
  try {
    const { sections } = await loadDetail(party);
    if (history.state.id !== party.id) return;
    field.value = buildPlaylistPrompt(party, sections);
    button.disabled = false;
  } catch (error) {
    console.warn(error);
    field.value = "La connexion ne passe pas. Revenez en arrière, puis réessayez.";
  }
}

async function copyText(field, button, done) {
  try {
    await navigator.clipboard.writeText(field.value);
    button.textContent = done;
    return true;
  } catch (error) {
    field.select();
    button.textContent = "Copiez le texte sélectionné";
    return false;
  }
}

async function copyMessage() {
  const { state } = history;
  if (await copyText($("#message"), $("#copy"), "Message copié")) markSent(state);
}

async function shareMessage() {
  const { state } = history;
  try {
    await navigator.share({ text: $("#message").value });
    markSent(state);
  } catch (error) {
    if (error.name !== "AbortError") copyMessage();  // AbortError : Julien a refermé le menu de partage
  }
}

/* ---------- Nouvelle fête ---------- */

const chosenEvent = () => $("[name=event]:checked").value;

/** Un anniversaire n'a qu'un prénom. */
function showEventFields() {
  const isBirthday = chosenEvent() === "birthday";
  for (const node of document.querySelectorAll("[data-wedding-only]")) node.hidden = isBirthday;
  $("#names-label").textContent = isBirthday ? "Le prénom de la personne fêtée" : "Les prénoms";
  $("#first").setAttribute("aria-label", isBirthday ? "Prénom de la personne fêtée" : "Premier prénom");
  $("#date-label").textContent = isBirthday ? "La date de la fête" : "La date du mariage";
  showError("");
}

function showError(text) {
  $("#new-error").textContent = text;
  $("#new-error").hidden = !text;
}

async function createLink(event) {
  event.preventDefault();
  const eventType = chosenEvent();
  const isBirthday = eventType === "birthday";
  const first = $("#first").value.trim();
  const second = isBirthday ? "" : $("#second").value.trim();
  const date = $("#date").value;
  if (!first || (!second && !isBirthday)) return showError("Il manque un prénom.");
  if (!date) return showError(isBirthday ? "Il manque la date de la fête." : "Il manque la date du mariage.");
  // Sur iPhone, toucher la case y met la date du jour : elle n'est donc jamais un vrai choix.
  if (date <= today()) return showError("Choisissez une date à venir.");
  showError("");
  const button = $("#create");
  button.disabled = true;
  button.textContent = "Création en cours…";
  try {
    const tracking = { phone: $("#new-phone").value, venue: $("#new-venue").value };
    const booked = $("[name=booked]:checked").value === "yes";
    const reply = await callGoogle("create", { eventType, first, second, date, tracking, booked });
    $("#new").reset();
    showEventFields();
    $(".picker").classList.add("empty");
    setParties(reply.weddings);
    $("#list-text").hidden = true;
    $("#retry").hidden = true;
    if (history.state.view === "new") go("party", reply.wedding.id, { replace: true, parent: history.state.from });
  } catch (error) {
    if (refused(error)) return;
    console.warn(error);
    showError("La connexion ne passe pas. Vous pouvez réessayer, la fiche ne sera pas créée en double.");
  } finally {
    button.disabled = false;
    button.textContent = "Créer la fiche";
  }
}

$("#back").addEventListener("click", () => history.back());
$("#open-new").addEventListener("click", () => go("new"));
$("#open-site").addEventListener("click", () => go("site"));
$("#new").addEventListener("submit", createLink);
$("#pin").addEventListener("submit", sendPin);
$("#skip").addEventListener("click", skipToForm);
for (const input of document.querySelectorAll("[name=event]")) input.addEventListener("change", showEventFields);
$("#date").addEventListener("input", (event) => $(".picker").classList.toggle("empty", !event.target.value));
$("#copy").addEventListener("click", copyMessage);
$("#share").addEventListener("click", shareMessage);
$("#share").hidden = !navigator.share;
$("#copy-prompt").addEventListener("click", () => copyText($("#prompt"), $("#copy-prompt"), "Texte copié"));
$("#retry").addEventListener("click", loadParties);
document.addEventListener("visibilitychange", refresh);
history.scrollRestoration = "manual";
addEventListener("popstate", () => { if (history.state) render(); });

if (KEY) {
  showEventFields();  // Safari peut rouvrir la page avec « Anniversaire » encore coché
  goHome();
  loadParties();
} else {
  go("private", null, { replace: true, parent: null });
}
