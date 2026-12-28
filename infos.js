"use strict";

/*
 * Questionnaire des mariés pour leur contrat. Google range leurs réponses dans la fiche client de Julien.
 * La page ne reçoit que les prénoms et la date : ce qui a déjà été envoyé n'est jamais renvoyé, le lien peut circuler.
 */
const $ = (selector) => document.querySelector(selector);
const EVENT_ID = new URLSearchParams(location.search).get("id") || "";
const DRAFT_KEY = `dixit-infos-${EVENT_ID}`;
const form = $("#infos");
const inputs = [...form.querySelectorAll("input")];
let received = false;

async function callGoogle(action, data = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(GOOGLE_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, id: EVENT_ID, ...data }),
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

function show(id) {
  for (const section of document.querySelectorAll("main > *")) section.hidden = section.id !== id;
  scrollTo(0, 0);
  $(`#${id} h1`).focus({ preventScroll: true });
}

/* Le brouillon reste sur ce téléphone jusqu'à l'envoi, puis il est effacé. */
const values = () => Object.fromEntries(inputs.map((input) => [input.name, input.value.trim()]));

function keepDraft() {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(values())); } catch (error) { /* mémoire refusée : tant pis pour le brouillon */ }
}

function restoreDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY)) || {};
    for (const input of inputs) if (typeof draft[input.name] === "string") input.value = draft[input.name];
  } catch (error) { /* brouillon illisible : on part de zéro */ }
}

async function start() {
  show("wait");
  $("#retry").hidden = true;
  $("#wait-text").textContent = "Un instant…";
  try {
    if (!EVENT_ID) throw Object.assign(new Error("lien sans code"), { code: "unknown" });
    const { partnerNames, date, ...reply } = await callGoogle("loadInfo");
    received = reply.received;
    $("#corner").textContent = partnerNames.join(" et ");
    $("#lead").textContent = `Quelques informations pour préparer le contrat de votre mariage, le ${frenchDate(date)}.`;
    $("#name1-label").textContent = `Nom et prénom ${withDe(partnerNames[0])}`;
    $("#name2-label").textContent = `Nom et prénom ${withDe(partnerNames[1])}`;
    $("#again").hidden = !received;
    restoreDraft();
    show("infos");
  } catch (error) {
    const isUnknown = error.code === "unknown";
    $("#wait-text").textContent = isUnknown
      ? "Ce lien n’est pas reconnu. Il a peut-être été coupé : demandez-moi de vous le renvoyer."
      : "La connexion ne passe pas. Vérifiez votre réseau, puis réessayez.";
    $("#retry").hidden = isUnknown;
  }
}

/** Au premier envoi il faut les coordonnées ; ensuite, seulement ce qui change. */
function findProblem(info) {
  for (const input of inputs) input.removeAttribute("aria-invalid");
  const mark = (input, text) => { input.setAttribute("aria-invalid", "true"); input.focus(); return text; };
  const empty = !received && inputs.find((input) => input.required && !info[input.name]);
  if (empty) return mark(empty, "Il manque une information : elle est nécessaire pour le contrat.");
  if (info.email && !/^\S+@\S+\.\S+$/.test(info.email)) return mark(form.elements.email, "Cette adresse e-mail ne semble pas complète.");
  if (info.phone && info.phone.replace(/\D/g, "").length < 8) return mark(form.elements.phone, "Ce numéro de téléphone ne semble pas complet.");
  return Object.values(info).some(Boolean) ? "" : "Remplissez au moins une case.";
}

async function send(event) {
  event.preventDefault();
  const info = values();
  const problem = findProblem(info);
  $("#error").textContent = problem;
  if (problem) return;
  const button = $("#send");
  button.disabled = true;
  button.textContent = "Envoi en cours…";
  try {
    await callGoogle("saveInfo", { info });
    try { localStorage.removeItem(DRAFT_KEY); } catch (error) { /* rien à effacer */ }
    form.reset();
    show("done");
  } catch (error) {
    console.warn(error);
    $("#error").textContent = error.code === "incomplete"
      ? "Il me manque une information obligatoire : vérifiez vos noms, l’adresse, le téléphone et l’e-mail."
      : "L’envoi n’a pas marché : la connexion ne passe pas. Vos réponses sont gardées ici, réessayez.";
  } finally {
    button.disabled = false;
    button.textContent = "Envoyer mes informations";
  }
}

form.addEventListener("input", keepDraft);
form.addEventListener("submit", send);
$("#retry").addEventListener("click", start);
start();
