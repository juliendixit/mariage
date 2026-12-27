"use strict";

/*
 * Le suivi du client sur la page privée de Julien : code personnel, étapes à cocher, fiche, prix et contrat.
 * Chargé avant liens.js, qui fournit $, el, go, callGoogle, partyOf et details.
 */

/* ---------- Code personnel ---------- */

let pinProblem = "";

function drawPin() {
  const first = pinProblem === "noPin";
  $("#pin-title").textContent = first ? "Choisissez votre code" : "Votre code";
  $("#pin-lead").textContent = first
    ? "Six chiffres faciles à retenir pour vous, mais pas une date de naissance. Il vous sera demandé à chaque ouverture."
    : "Il protège les coordonnées et les contrats de vos clients.";
  $("#pin-again").hidden = !first;
  $("#pin-send").textContent = first ? "Enregistrer ce code" : "Ouvrir";
  $("#pin").reset();
  pinError({ wrongPin: "Ce n’est pas le bon code.", locked: "Trop d’essais. Attendez 15 minutes, puis réessayez." }[pinProblem]);
}

function pinError(text = "") {
  $("#pin-error").textContent = text;
  $("#pin-error").hidden = !text;
}

function rememberPin(value) {
  pin = value;
  try { sessionStorage.setItem(PIN_MEMORY, value); } catch (error) { /* mémoire refusée : le code sera redemandé */ }
}

async function sendPin(event) {
  event.preventDefault();
  const first = pinProblem === "noPin";
  const typed = $("#pin-code").value.trim();
  if (!/^\d{6}$/.test(typed)) return pinError("Il faut 6 chiffres.");
  if (first && typed !== $("#pin-repeat").value.trim()) return pinError("Les deux codes ne sont pas les mêmes.");
  pinError();
  const button = $("#pin-send");
  const label = button.textContent;
  button.disabled = true;
  button.textContent = "Un instant…";
  try {
    const reply = await callGoogle(first ? "setPin" : "list", { pin: typed });
    rememberPin(typed);
    if (reply.weddings) setParties(reply.weddings);
    goHome();
    loadParties();
  } catch (error) {
    button.textContent = label;
    if (PIN_ERRORS.includes(error.code)) {
      pinProblem = error.code;
      drawPin();
    } else {
      console.warn(error);
      pinError("La connexion ne passe pas. Réessayez.");
    }
  } finally {
    button.disabled = false;
  }
}

function lockPage() {
  rememberPin("");
  parties = [];
  details.clear();
  pinProblem = "pin";
  go("pin", null, { replace: true, parent: null });
}

/* ---------- Étapes ---------- */

const BOOKED = ["site", "agreed", "contract", "signed", "deposit"];
const stepsOf = (party) => (party.eventType === "birthday" ? ["site", "agreed", "deposit", "form"] : [...BOOKED, "form"]);
const isDone = (party, step) => Boolean(party.tracking && party.tracking.steps[step]);
const daysUntil = (date) => Math.round((Date.parse(date) - Date.parse(today())) / 86400000);

function euros(amount) {
  const [whole, decimals] = amount.toFixed(2).split(".");
  return `${whole.replace(/\B(?=(\d{3})+$)/g, "\u00a0")}${decimals === "00" ? "" : `,${decimals}`}\u00a0€`;
}

function moneyLine({ tracking }) {
  if (!tracking || !tracking.money) return "";
  const { deposit, balance } = tracking.money;
  return `${euros(deposit + balance)} : acompte ${euros(deposit)}, solde ${euros(balance)}`;
}

/** À partir de deux semaines avant la fête, et tant qu'il n'est pas coché, même après. */
function balanceDue(party) {
  if (!party.tracking || isDone(party, "balance") || daysUntil(party.date) > 14) return false;
  const { money } = party.tracking;
  return (isDone(party, "signed") || isDone(party, "agreed")) && (!money || money.balance > 0);
}

/**
 * L'étiquette de la liste : la première chose à faire après la dernière case cochée. Une étape sautée n'est donc jamais
 * réclamée, sauf l'acompte. Sans aucun suivi (fête créée avant), les réponses et la playlist commandent seules.
 */
function nextStep(party) {
  if (!party.tracking) return null;
  const { meeting, money } = party.tracking;
  if (isDone(party, "signed") && !isDone(party, "deposit") && (!money || money.deposit > 0)) return ["Acompte à recevoir", ""];
  if (party.submittedAt) return null;
  const steps = stepsOf(party);
  const last = Math.max(...steps.map((step, i) => (isDone(party, step) ? i : -1)));
  return {
    site: ["Nouvelle demande", ""],
    agreed: [meeting ? "Rendez-vous prévu" : "Rendez-vous à fixer", meeting ? "tag-wait" : ""],
    contract: ["Contrat à envoyer", ""],
    signed: ["Contrat envoyé", "tag-wait"],
    deposit: ["Acompte à recevoir", ""],
    form: ["Formulaire à envoyer", ""],
  }[steps[last + 1]] || null;
}

function drawSteps(party, left) {
  const { submittedAt, playlist } = party;
  const { money, meeting } = party.tracking || {};
  const amount = (key) => (money ? ` : ${euros(money[key])}` : "");
  const box = (step, text, note) => {
    const input = el("input", { type: "checkbox", checked: isDone(party, step) || (step === "form" && Boolean(submittedAt)) });
    input.disabled = step === "form" && Boolean(submittedAt);
    input.addEventListener("change", () => setSteps(party, [step], input.checked));
    return el("li", { className: "step-box" }, el("label", {}, input, el("span", {}, text, note ? el("small", { textContent: note }) : null)));
  };
  const auto = (done, text) => el("li", { className: done ? "done" : "" }, text, done ? el("span", { className: "sr", textContent: " (fait)" }) : null);
  const day = (step) => (isDone(party, step) ? `le ${new Date(party.tracking.steps[step]).toLocaleDateString("fr-FR")}` : "");
  const isBirthday = party.eventType === "birthday";
  $("#steps").replaceChildren(
    box("site", "Site envoyé", day("site")),
    box("agreed", "Rendez-vous fait, c’est d’accord", day("agreed") || meeting),
    ...(isBirthday ? [] : [box("contract", "Contrat envoyé", day("contract")), box("signed", "Contrat signé", day("signed"))]),
    box("deposit", `Acompte reçu${amount("deposit")}`, day("deposit")),
    box("form", "Formulaire envoyé", day("form")),
    auto(submittedAt, submittedAt ? `Réponses reçues le ${new Date(submittedAt).toLocaleDateString("fr-FR")}` : "Réponses en attente"),
    auto(playlist, playlist ? "Playlist préparée" : "Playlist à préparer"),
    ...(playlist ? [auto(!left, left ? `Titres : ${left}` : "Tous les titres sont là")] : []),
    box("balance", `Solde reçu${amount("balance")}`, day("balance")),
  );
  $("#step-error").textContent = "";
  $("#skip").hidden = Boolean(submittedAt) || stepsOf(party).slice(0, -1).some((step) => isDone(party, step));
  $("#party-unsaved").hidden = !unsaved.has(party.id);
}

/** Garde ce que Google répond, et redessine la page de la fête si elle est toujours affichée. */
function keepTracking(id, tracking) {
  const party = partyOf(id);
  if (party) party.tracking = tracking;
  if (party && history.state.view === "party" && history.state.id === id) drawParty(party);
}

async function setSteps(party, steps, done) {
  for (const input of document.querySelectorAll("#steps input, #skip")) input.disabled = true;
  try {
    keepTracking(party.id, (await callGoogle("step", { id: party.id, steps, done })).tracking);
  } catch (error) {
    if (refused(error)) return;
    console.warn(error);
    if (history.state.view !== "party" || history.state.id !== party.id) return;
    drawParty(partyOf(party.id) || party);
    $("#step-error").textContent = "Ce n’est pas enregistré : la connexion ne passe pas. Réessayez.";
  } finally {
    $("#skip").disabled = false;
  }
}

function skipToForm() {
  const party = partyOf(history.state.id);
  setSteps(party, stepsOf(party).slice(0, -1), true);
}

/** Message envoyé ou copié : l'étape se coche toute seule. */
function markSent({ view, id }) {
  const party = id && partyOf(id);
  const step = { site: "site", ready: "form" }[view];
  if (party && step && !isDone(party, step)) setSteps(party, [step], true);
}

/* ---------- Fiche du client ---------- */

const CLIENT_FIELDS = [
  ["Le client", [
    ["fullName1", "Nom et prénom"], ["fullName2", "Nom et prénom du second marié", { wedding: true }],
    ["phone", "Téléphone", { type: "tel" }], ["email", "E-mail", { type: "email", autocapitalize: "off" }], ["address", "Adresse"],
    ["meeting", "Rendez-vous", { placeholder: "Mardi 12 janvier à 18 h, en visio" }],
  ]],
  ["Le jour J", [
    ["venue", "Lieu de réception, nom et adresse"], ["ceremonyPlace", "Lieu de la cérémonie, si vous la sonorisez", { wedding: true }],
    ["arrival", "Votre heure d’arrivée"], ["cocktail", "Début du cocktail"], ["end", "Heure de fin imposée par le lieu"],
    ["onSite", "Contact sur place, nom et téléphone"],
  ]],
];

const unsaved = new Map();  // code d'une fête → fiche que Google n'a pas encore confirmée
let saving = Promise.resolve();

/** « 1 800,50 » → 1800.5 ; null si ce n'est pas un montant. */
function readAmount(text) {
  const plain = text.replace(/[\s€]/g, "").replace(",", ".");
  return /^\d{1,5}(\.\d{1,2})?$/.test(plain) ? Number(plain) : (plain ? null : 0);
}

/** Une à la fois et dans l'ordre : la dernière version de la fiche est toujours la dernière enregistrée. */
function saveClient(party, file, status) {
  unsaved.set(party.id, file);
  status("Enregistrement…");
  saving = saving.then(async () => {
    if (unsaved.get(party.id) !== file) return;  // une version plus récente attend déjà
    try {
      const reply = await callGoogle("track", { id: party.id, tracking: file });
      if (unsaved.get(party.id) === file) unsaved.delete(party.id);
      const detail = details.get(party.id);
      if (detail) detail.then((known) => { known.tracking = { contracts: [], ...known.tracking, ...file }; }, () => {});
      keepTracking(party.id, reply.tracking);
      if (!unsaved.has(party.id)) status("Enregistré");
    } catch (error) {
      if (refused(error)) return;
      console.warn(error);
      status("Pas enregistré : la connexion ne passe pas.", true);
      keepTracking(party.id, (partyOf(party.id) || party).tracking);
    }
  });
}

function drawClient({ tracking, prices }, party) {
  const isBirthday = party.eventType === "birthday";
  const known = { fullName1: party.partnerNames[0] || "", fullName2: party.partnerNames[1] || "", ...tracking, ...unsaved.get(party.id) };
  const file = {};
  // Un prix que Google n'a pas encore reçu repart avec la prochaine modification.
  const waiting = unsaved.get(party.id);
  if (waiting && waiting.money) file.money = waiting.money;
  const status = el("p", { className: "hint save-status" });
  status.setAttribute("role", "status");
  const retry = el("button", { type: "button", className: "btn-add", textContent: "Réessayer", hidden: true });
  const save = () => saveClient(party, { ...file }, (text, failed = false) => {
    status.textContent = text;
    status.classList.toggle("error", failed);
    retry.hidden = !failed;
  });
  retry.addEventListener("click", save);

  const field = ([key, label, { type = "text", wedding = false, ...options } = {}]) => {
    if (wedding && isBirthday) return null;
    file[key] = known[key] || "";
    const input = el("input", { type, value: file[key], maxLength: 300, ...options });
    input.addEventListener("change", () => { file[key] = input.value; save(); });
    return el("label", { className: "field" }, el("span", { textContent: isBirthday && key === "fullName1" ? "Nom et prénom du client" : label }), input);
  };
  const notes = el("textarea", { rows: 4, value: known.notes || "", maxLength: 5000 });
  file.notes = notes.value;
  notes.addEventListener("change", () => { file.notes = notes.value; save(); });

  const call = known.phone ? el("a", { className: "btn-add call", href: `tel:${known.phone.replace(/[^\d+]/g, "")}`, textContent: "Appeler" }) : null;
  return [
    status, retry, call,
    ...CLIENT_FIELDS.map(([title, fields]) => el("section", { className: "client-part" }, el("h2", { textContent: title }), ...fields.map(field))),
    el("section", { className: "client-part" }, el("h2", { textContent: "Le prix" }),
      ...drawMoney(known.money, prices, isBirthday, (money) => { file.money = money; save(); })),
    el("section", { className: "client-part" }, el("h2", { textContent: "Vos notes" }),
      el("label", { className: "field" }, el("span", { textContent: "Pour vous seul" }), notes)),
  ];
}

/** Julien tape l'acompte et le solde : le total est leur somme, et le contrat suit. */
function drawMoney(saved, prices, isBirthday, onChange) {
  const start = saved || { deposit: prices.deposit, balance: prices.package - prices.deposit, km: 0, ceremony: false };
  const amountField = (label, value, unit) => {
    const input = el("input", { type: "text", inputMode: "decimal", value: String(value).replace(".", ","), maxLength: 12 });
    return { input, node: el("label", { className: "field" }, el("span", { textContent: `${label}, en ${unit}` }), input) };
  };
  const deposit = amountField("Acompte", start.deposit, "euros");
  const balance = amountField("Solde", start.balance, "euros");
  const km = amountField("", start.km, "");
  km.node.firstChild.textContent = `Km au-delà de 100 km (${euros(prices.km)} le km)`;
  const ceremony = el("input", { type: "checkbox", checked: start.ceremony });
  const total = el("p", { className: "total" });
  const explain = el("p", { className: "hint" });
  explain.setAttribute("role", "status");
  const error = el("p", { className: "error" });
  error.setAttribute("role", "alert");

  const optionsOf = (kilometers) => (ceremony.checked ? prices.ceremony : 0) + Math.round(kilometers * prices.km * 100) / 100;
  let options = optionsOf(start.km);

  const read = () => ({ deposit: readAmount(deposit.input.value), balance: readAmount(balance.input.value), km: readAmount(km.input.value), ceremony: ceremony.checked });
  const show = () => {
    const money = read();
    error.textContent = "";
    if ([money.deposit, money.balance, money.km].includes(null)) {
      error.textContent = "Un montant n’est pas lisible. Écrivez par exemple 600 ou 1440,50.";
      return null;
    }
    const sum = money.deposit + money.balance;
    const extra = optionsOf(money.km);
    const own = Math.round((sum - extra) * 100) / 100;
    total.textContent = `Total : ${euros(sum)}`;
    if (own <= 0) {
      error.textContent = "Le total est trop bas pour les options choisies.";
      return null;
    }
    const gap = Math.round((prices.package - own) * 100) / 100;
    explain.textContent = [
      extra ? `Dont ${euros(own)} de forfait et ${euros(extra)} d’options.` : "",
      isBirthday || !gap ? "" : gap > 0 ? `Remise de ${euros(gap)} sur votre forfait habituel (${euros(prices.package)}). Elle n’est pas écrite dans le contrat.`
        : `${euros(-gap)} de plus que votre forfait habituel (${euros(prices.package)}).`,
      !isBirthday && money.deposit > sum / 2 ? "L’acompte dépasse la moitié du total. Votre contrat prévoit 50 % du total pour une annulation entre 6 et 2 mois : vérifiez que cela vous convient." : "",
    ].filter(Boolean).join(" ");
    return money;
  };
  const confirm = saved ? null : el("button", { type: "button", className: "btn-add", textContent: "Garder ce prix" });
  const changed = () => {
    const money = show();
    if (!money) return;
    if (confirm) confirm.hidden = true;
    onChange(money);
  };
  /** Une option ajoutée ou retirée se reporte sur le solde ; Julien peut ensuite le changer. */
  const optionChanged = () => {
    const kilometers = readAmount(km.input.value);
    const rest = readAmount(balance.input.value);
    if (kilometers !== null && rest !== null) {
      const next = optionsOf(kilometers);
      balance.input.value = String(Math.max(0, Math.round((rest + next - options) * 100) / 100)).replace(".", ",");
      options = next;
    }
    changed();
  };
  deposit.input.addEventListener("change", changed);
  balance.input.addEventListener("change", changed);
  km.input.addEventListener("change", optionChanged);
  ceremony.addEventListener("change", optionChanged);
  show();

  if (confirm) confirm.addEventListener("click", changed);
  return [
    ...(isBirthday ? [] : [el("label", { className: "check field" }, ceremony, el("span", { textContent: `Sonoriser la cérémonie (${euros(prices.ceremony)})` }))]),
    ...(isBirthday ? [] : [km.node]), el("div", { className: "two" }, deposit.node, balance.node), total, explain, error, confirm,
  ];
}

/* ---------- Contrat ---------- */

const CONTRACT_NEEDS = { fullName1: "nom du premier marié", fullName2: "nom du second marié", address: "adresse", phone: "téléphone", email: "e-mail",
  venue: "lieu de réception", arrival: "heure d’arrivée", cocktail: "début du cocktail", end: "heure de fin", onSite: "contact sur place" };
const MAX_SIGNED = 10 * 1024 * 1024;

function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function drawContract({ tracking }, party) {
  const openClient = (text) => el("button", { type: "button", className: "btn btn-dark", textContent: text, onclick: () => go("client", party.id) });
  const money = party.tracking && party.tracking.money;
  const place = el("div", {}, el("p", { className: "hint", textContent: "Chargement…" }));
  if (!money) {
    place.replaceChildren(el("p", { className: "notice", textContent: "Il manque le prix. Dans la fiche client, vérifiez l’acompte et le solde, puis touchez « Garder ce prix »." }), openClient("Ouvrir la fiche client"));
  } else {
    loadContract(party, place, openClient);
  }
  return [place, signedPart(party, (tracking && tracking.contracts) || [])];
}

async function loadContract(party, place, openClient) {
  let reply;
  let detail;
  try {
    await saving;  // la fiche vient peut-être d'être modifiée
    [reply, detail] = await Promise.all([callGoogle("contract", { id: party.id }), loadDetail(party)]);
  } catch (error) {
    if (refused(error)) return;
    console.warn(error);
    place.replaceChildren(el("p", { className: "error", textContent: "La connexion ne passe pas." }),
      el("button", { type: "button", className: "btn-add", textContent: "Réessayer", onclick: () => loadContract(party, place, openClient) }));
    return;
  }
  const names = party.partnerNames.join(" et ");
  const file = new File([contractPdf(reply.blocks)], `Contrat Dixit Music - ${names}.pdf`, { type: "application/pdf" });
  const known = detail.tracking || {};
  const missing = Object.keys(CONTRACT_NEEDS).filter((key) => !known[key]).map((key) => CONTRACT_NEEDS[key]);
  if (party.tracking.money.ceremony && !known.ceremonyPlace) missing.push("lieu de la cérémonie");
  const { deposit } = party.tracking.money;
  const text = `Bonjour ${names},

Voici votre contrat pour le ${frenchDate(party.date)}. Relisez-le tranquillement, signez-le tous les deux, puis renvoyez-le-moi${deposit ? ` avec l’acompte de ${euros(deposit)}` : ""}. Votre date sera alors réservée.

N’hésitez pas si vous avez la moindre question.

Julien, Dixit Music`;
  const message = el("textarea", { rows: 9, value: text });
  const status = el("p", { className: "hint" });
  status.setAttribute("role", "status");
  const canShare = Boolean(navigator.canShare && navigator.canShare({ files: [file] }));

  const archive = async () => {
    status.textContent = "Copie du contrat dans votre Google Drive…";
    try {
      const saved = await callGoogle("saveContract", { id: party.id, kind: "sent", mimeType: file.type, data: await toBase64(file) }, 90000);
      details.delete(party.id);
      keepTracking(party.id, saved.tracking);
      status.textContent = "Une copie est dans votre Google Drive, et l’étape « Contrat envoyé » est cochée.";
    } catch (error) {
      if (refused(error)) return;
      console.warn(error);
      status.replaceChildren("La copie dans Google Drive n’est pas faite : la connexion ne passe pas. ",
        el("button", { type: "button", className: "btn-add", textContent: "Refaire la copie", onclick: archive }));
    }
  };
  const share = async () => {
    try {
      await navigator.share({ files: [file], text: message.value });
      archive();
    } catch (error) {
      if (error.name === "AbortError") return;
      console.warn(error);
      status.textContent = "L’envoi n’a pas marché. Utilisez « Enregistrer le PDF ».";
    }
  };
  const download = () => {
    const url = URL.createObjectURL(file);
    el("a", { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    archive();
  };
  const copy = el("button", { type: "button", className: "btn btn-plain", textContent: "Copier le message" });
  copy.addEventListener("click", () => copyText(message, copy, "Message copié"));

  place.replaceChildren(
    el("p", { className: "total", textContent: moneyLine(party) }),
    ...(missing.length ? [el("p", { className: "notice", textContent: `À compléter dans la fiche, sinon il y aura des pointillés à remplir à la main : ${missing.join(", ")}.` })] : []),
    ...(reply.mediator ? [] : [el("p", { className: "notice", textContent: "Le contrat parle du médiateur de la consommation sans le nommer. Donnez son nom à Claude dès que vous l’avez." })]),
    el("details", { className: "moment" }, el("summary", {}, el("strong", { textContent: "Relire le contrat" }), el("span", { textContent: "Tout le texte, déjà rempli" })),
      el("div", { className: "contract-text" }, ...contractPreview(reply.blocks))),
    el("label", { className: "field lead" }, el("span", { textContent: "Votre message, avec le contrat" }), message),
    el("div", { className: "owner-actions" },
      canShare ? el("button", { type: "button", className: "btn btn-gold", textContent: "Envoyer le contrat", onclick: share }) : null,
      el("button", { type: "button", className: "btn btn-dark", textContent: "Enregistrer le PDF", onclick: download }),
      copy, status),
  );
}

/** Le contrat signé revient en PDF ou en photos : il est rangé avec les autres. */
function signedPart(party, contracts) {
  const status = el("p", { className: "hint" });
  status.setAttribute("role", "status");
  const list = el("ul", { className: "files" });
  const showList = (all) => list.replaceChildren(...all.map(({ kind, url, savedAt }) => el("li", {},
    el("a", { href: url, target: "_blank", rel: "noopener", textContent: `${kind === "signed" ? "Signé, rangé" : "Envoyé"} le ${new Date(savedAt).toLocaleDateString("fr-FR")}` }))));
  showList(contracts);
  const input = el("input", { type: "file", accept: "application/pdf,image/jpeg,image/png,image/heic", multiple: true, className: "sr" });
  const label = el("label", { className: "btn-add pick" }, "Ranger le contrat signé", input);
  input.addEventListener("change", async () => {
    const files = [...input.files];
    input.disabled = true;
    let done = 0;
    try {
      for (const one of files) {
        if (one.size > MAX_SIGNED) throw Object.assign(new Error("trop lourd"), { code: "tooBig" });
        status.textContent = `Envoi ${done + 1} sur ${files.length}…`;
        const saved = await callGoogle("saveContract", { id: party.id, kind: "signed", mimeType: one.type, data: await toBase64(one) }, 120000);
        done += 1;
        details.delete(party.id);
        keepTracking(party.id, saved.tracking);
        showList(saved.contracts);
      }
      status.textContent = "C’est rangé, et l’étape « Contrat signé » est cochée.";
    } catch (error) {
      if (refused(error)) return;
      console.warn(error);
      const reason = { tooBig: "un fichier dépasse 10 Mo", incomplete: "ce type de fichier n’est pas accepté, il faut un PDF ou une photo" }[error.code] || "la connexion ne passe pas";
      status.textContent = `${done} sur ${files.length} rangé${done > 1 ? "s" : ""} : ${reason}.`;
    } finally {
      input.disabled = false;
      input.value = "";
    }
  });
  return el("section", { className: "client-part" }, el("h2", { textContent: "Le contrat signé" }),
    el("p", { className: "hint", textContent: "Ajoutez le PDF ou les photos reçus. Ils vont dans votre Google Drive, dossier « Contrats »." }), label, status, list);
}
