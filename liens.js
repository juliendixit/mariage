"use strict";

/*
 * Page privée de Julien : créer le lien d'un couple, l'envoyer, voir qui a répondu, supprimer un couple.
 * Son code secret est à la fin de l'adresse, après le « # » : cette partie n'est jamais transmise à l'hébergeur.
 */
const $ = (selector) => document.querySelector(selector);
const KEY = location.hash.slice(1);
const REPLY_TIMEOUT = 30000;

async function callGoogle(action, data = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REPLY_TIMEOUT);
  try {
    const response = await fetch(GOOGLE_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, key: KEY, ...data }),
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

/** Une seule partie du haut est visible à la fois : la page refusée, le formulaire ou le message prêt. */
function showTop(id) {
  for (const name of ["private", "new", "ready"]) $(`#${name}`).hidden = name !== id;
  $("#list").hidden = id === "private";
}

const today = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
};

/* ---------- Liste ---------- */

/** Un bouton de la liste ; « label » précise de quel couple il s'agit à qui n'a que la voix de l'iPhone. */
function makeButton(text, className, label, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  if (label) button.setAttribute("aria-label", label);
  button.addEventListener("click", onClick);
  return button;
}

function showWeddings(weddings) {
  weddings.sort((a, b) => a.date.localeCompare(b.date));
  $("#list-text").textContent = weddings.length ? "" : "Aucun pour l’instant.";
  $("#list-text").hidden = weddings.length > 0;
  $("#retry").hidden = true;
  $("#weddings").replaceChildren(...weddings.map((wedding) => {
    const item = document.createElement("li");
    const text = document.createElement("div");
    const names = document.createElement("strong");
    names.textContent = wedding.partnerNames.join(" et ");
    const date = document.createElement("span");
    date.textContent = frenchDate(wedding.date);
    const state = document.createElement("span");
    state.className = wedding.submittedAt ? "answered" : "";
    state.textContent = wedding.submittedAt
      ? `Réponses reçues le ${new Date(wedding.submittedAt).toLocaleDateString("fr-FR")}`
      : "Pas encore de réponses";
    text.append(names, date, state);
    const actions = document.createElement("div");
    actions.className = "wedding-actions";
    const label = withDe(names.textContent);
    actions.append(
      makeButton("Le lien", "btn-add", `Le lien ${label}`, () => showReady(wedding)),
      makeButton("Supprimer", "delete", `Supprimer le mariage ${label}`, () => askDelete(wedding, item)),
    );
    item.append(text, actions);
    return item;
  }));
}

/* ---------- Suppression ---------- */

function askDelete(wedding, item) {
  const names = wedding.partnerNames.join(" et ");
  const row = [...item.childNodes];
  const box = document.createElement("div");
  box.className = "delete-box";
  const question = document.createElement("p");
  question.textContent = `Supprimer ${names} ?`;
  question.tabIndex = -1;
  const detail = document.createElement("p");
  detail.textContent = "Leur lien ne marchera plus et leurs réponses seront effacées.";
  const error = document.createElement("p");
  error.className = "error";
  error.setAttribute("role", "alert");
  const yes = makeButton("Oui, supprimer", "btn btn-danger", "", async () => {
    yes.disabled = no.disabled = true;
    yes.textContent = "Suppression en cours…";
    error.textContent = "";
    try {
      const { weddings } = await callGoogle("delete", { id: wedding.id });
      if (shownWedding && shownWedding.id === wedding.id) showNew();
      showWeddings(weddings);
      $("#deleted").textContent = `${names} : c’est supprimé.`
        + (wedding.submittedAt ? " Pensez à supprimer aussi leurs e-mails dans votre boîte." : "");
      $("#deleted").hidden = false;
    } catch (problem) {
      console.warn(problem);
      yes.disabled = no.disabled = false;
      yes.textContent = "Oui, supprimer";
      error.textContent = "La connexion ne passe pas. Réessayez.";
    }
  });
  const no = makeButton("Non, garder", "btn btn-plain", "", () => item.replaceChildren(...row));
  box.append(question, detail, error, yes, no);
  $("#deleted").hidden = true;
  item.replaceChildren(box);
  question.focus();
}

async function loadWeddings() {
  $("#list-text").hidden = false;
  $("#list-text").textContent = "Chargement…";
  $("#retry").hidden = true;
  try {
    showWeddings((await callGoogle("list")).weddings);
  } catch (error) {
    if (error.code === "forbidden") return showTop("private");
    console.warn(error);
    $("#list-text").textContent = "La connexion ne passe pas.";
    $("#retry").hidden = false;
  }
}

/* ---------- Message prêt ---------- */

let shownWedding = null;

function showNew() {
  shownWedding = null;
  showTop("new");
}

function showReady(wedding) {
  shownWedding = wedding;
  const names = wedding.partnerNames.join(" et ");
  $("#ready-title").textContent = `Le lien ${withDe(names)} est prêt`;
  $("#message").value = `Bonjour ${names},

Pour préparer la musique de votre mariage, voici votre formulaire personnel :
${wedding.link}

Vous pouvez le remplir sur votre téléphone, en plusieurs fois, et chacun de votre côté avec ce même lien. À la fin, pensez à toucher « Envoyer mes réponses ». L’idéal serait de me l’envoyer un mois avant le mariage.

Ce lien est personnel, merci de ne pas le partager.

Julien, Dixit Music`;
  $("#copy").textContent = "Copier le message";
  showTop("ready");
  scrollTo(0, 0);
  $("#ready-title").focus({ preventScroll: true });
}

async function copyMessage() {
  try {
    await navigator.clipboard.writeText($("#message").value);
    $("#copy").textContent = "Message copié";
  } catch (error) {
    $("#message").select();
    $("#copy").textContent = "Copiez le texte sélectionné";
  }
}

async function shareMessage() {
  try {
    await navigator.share({ text: $("#message").value });
  } catch (error) {
    if (error.name !== "AbortError") copyMessage();  // AbortError : Julien a refermé le menu de partage
  }
}

/* ---------- Nouveau mariage ---------- */

function showError(text) {
  $("#new-error").textContent = text;
  $("#new-error").hidden = !text;
}

async function createLink(event) {
  event.preventDefault();
  const [first, second] = ["#first", "#second"].map((id) => $(id).value.trim());
  const date = $("#date").value;
  if (!first || !second) return showError("Il manque un prénom.");
  if (!date) return showError("Il manque la date du mariage.");
  // Sur iPhone, toucher la case y met la date du jour : elle n'est donc jamais un vrai choix.
  if (date <= today()) return showError("Choisissez une date à venir.");
  showError("");
  const button = $("#create");
  button.disabled = true;
  button.textContent = "Création en cours…";
  try {
    const reply = await callGoogle("create", { first, second, date });
    $("#new").reset();
    $(".picker").classList.add("empty");
    showWeddings(reply.weddings);
    showReady(reply.wedding);
  } catch (error) {
    if (error.code === "forbidden") return showTop("private");
    console.warn(error);
    showError("La connexion ne passe pas. Vous pouvez réessayer, le lien ne sera pas créé en double.");
  } finally {
    button.disabled = false;
    button.textContent = "Créer le lien";
  }
}

$("#new").addEventListener("submit", createLink);
$("#date").addEventListener("input", (event) => $(".picker").classList.toggle("empty", !event.target.value));
$("#copy").addEventListener("click", copyMessage);
$("#share").addEventListener("click", shareMessage);
$("#share").hidden = !navigator.share;
$("#retry").addEventListener("click", loadWeddings);
$("#another").addEventListener("click", () => { showNew(); scrollTo(0, 0); });

if (KEY) {
  showNew();
  loadWeddings();
} else {
  showTop("private");
}
