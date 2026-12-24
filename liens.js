"use strict";

/*
 * Page privée de Julien : créer le lien d'un couple, l'envoyer, voir qui a répondu.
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
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn-add";
    button.textContent = "Le lien";
    button.setAttribute("aria-label", `Le lien de ${names.textContent}`);
    button.addEventListener("click", () => showReady(wedding));
    item.append(text, button);
    return item;
  }));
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

function showReady(wedding) {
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
$("#another").addEventListener("click", () => { showTop("new"); scrollTo(0, 0); });

if (KEY) {
  showTop("new");
  loadWeddings();
} else {
  showTop("private");
}
