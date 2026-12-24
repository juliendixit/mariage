"use strict";

/*
 * Textes affichés et récapitulatif des réponses.
 * Ce fichier sert deux fois, à l’identique : dans le formulaire, et dans Apps Script (fichier « Recap »),
 * pour l’e-mail. Après une modification : le recopier aussi là-bas, puis déployer une nouvelle version.
 */

/* ---------- Choix proposés : [code enregistré, texte affiché] ---------- */

const OPTIONS = {
  yesNo: [[true, "Oui"], [false, "Non"]],
  respondent: [["guestOfHonour", "C’est mon anniversaire"], ["relative", "C’est l’anniversaire d’un proche"]],
  amount: [["few", "Peu"], ["some", "Pas mal"], ["many", "Beaucoup"]],
  energy: [[1, "1 sur 5"], [2, "2 sur 5"], [3, "3 sur 5"], [4, "4 sur 5"], [5, "5 sur 5"]],
  share: [[0, "Très peu"], [25, "Un quart"], [50, "La moitié"], [75, "Trois quarts"], [100, "Presque tout"]],
  ending: [["fullEnergy", "À fond jusqu’au bout"], ["gentle", "En douceur"]],
  decades: [[1960, "Années 60"], [1970, "Années 70"], [1980, "Années 80"], [1990, "Années 90"],
    [2000, "Années 2000"], [2010, "Années 2010"], [2020, "Années 2020"]],
  radios: [["funRadio", "Fun Radio"], ["skyrock", "Skyrock"], ["nrj", "NRJ"], ["radioFg", "Radio FG"],
    ["nostalgie", "Nostalgie"], ["virginEurope2", "Virgin / Europe 2"]],
  cultures: [["portugal", "Portugal"], ["antilles", "Antilles"], ["maghreb", "Maghreb"],
    ["corsica", "Corse"], ["italy", "Italie"], ["spain", "Espagne"]],
  avoid: [["groupDances", "Chenilles et danses en groupe"], ["slows", "Slows"], ["electro", "Trop électro"],
    ["rap", "Rap"], ["eighties", "Années 80"], ["latin", "Latino, reggaeton"], ["hardRock", "Hard rock, métal"],
    ["frenchPop", "Variété française"]],
  calmStyles: [["lounge", "Lounge"], ["jazz", "Jazz, swing"], ["soulFunk", "Soul, funk"], ["bossa", "Bossa nova"],
    ["acoustic", "Acoustique"], ["pop", "Pop"], ["frenchPop", "Variété française"], ["house", "House douce"]],
  partyStyles: [["disco", "Disco"], ["soulFunk", "Soul, funk"], ["frenchPop", "Variété française"], ["pop", "Pop"],
    ["rock", "Rock"], ["house", "House, électro"], ["rap", "Rap, hip-hop"], ["rnb", "R’n’B"], ["latin", "Latino, reggaeton"]],
};

const MOMENT_TITLES = {
  coupleEntrance: "L’entrée dans la salle",
  firstDance: "L’ouverture de bal",
  cake: "La pièce montée",
  guestOfHonourEntrance: "L’arrivée de la personne fêtée",
  birthdayCake: "Le gâteau",
  lastSong: "La dernière chanson",
  tribute: "Un hommage",
  other: "Un autre moment",
};

/* ---------- Récapitulatif ---------- */

/** « de Marie », « d’Hugo », « de Yann », « d’Yves » */
function withDe(name) {
  return /^(?:[aeiouhàâäéèêëîïôöùûüœæ]|y[^aeiou])/i.test(name) ? `d’${name}` : `de ${name}`;
}

/** « 2027-06-14 » → « lundi 14 juin 2027 » */
function frenchDate(iso) {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return String(iso || "");
  const days = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  const months = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre",
    "novembre", "décembre"];
  const day = date.getUTCDate();
  return `${days[date.getUTCDay()]} ${day === 1 ? "1er" : day} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/**
 * Réponses → [{ page, title, lines: [{ label, items: ["texte", …] }] }], une entrée par page du formulaire.
 * Les questions sans réponse n’y sont pas ; une page sans aucune réponse a une liste « lines » vide.
 */
function summarize(answers) {
  const object = (value) => (value && typeof value === "object" ? value : {});
  const list = (value) => (Array.isArray(value) ? value : []);
  const text = (value) => (typeof value === "string" || typeof value === "number" ? String(value).trim() : "");
  const join = (parts, separator) => parts.map(text).filter(Boolean).join(separator);
  const one = (group, value) => (OPTIONS[group].find(([code]) => code === value) || [])[1];
  const many = (group, values) => OPTIONS[group].filter(([code]) => list(values).includes(code)).map(([, label]) => label);
  const time = (value) => text(value).replace(/^0?(\d+):(\d\d)$/, (_, h, m) => (m === "00" ? `${h} h` : `${h} h ${m}`));
  const track = (value) => {
    const { title, artist, year } = object(value);
    if (!text(title)) return "";
    return join([title, artist], " – ") + (text(year) ? ` (${text(year)})` : "");
  };
  const tracks = (values) => list(values).map(track);

  const sections = [];
  const section = (page, title, rows) => {
    const lines = rows
      .map(([label, value]) => ({ label, items: (Array.isArray(value) ? value : [value]).map(text).filter(Boolean) }))
      .filter((line) => line.items.length);
    sections.push({ page, title, lines });
  };

  const isBirthday = answers.eventType === "birthday";
  const wedding = object(answers.wedding);
  const birthday = object(answers.birthday);
  const venue = object(isBirthday ? birthday.venue : wedding.venue);
  const schedule = object(isBirthday ? birthday.schedule : wedding.schedule);
  const ceremony = object(wedding.ceremony);
  const names = isBirthday ? [text(birthday.firstName)] : list(wedding.partnerNames).map(text);
  const onSite = ceremony.onSite === true;
  const isRelative = birthday.respondent === "relative";
  const isSurprise = isRelative && birthday.surprise === true;
  if (isBirthday) section("fete", "La fête", [
    ["Personne fêtée", names[0]],
    ["Âge fêté", text(birthday.age) && `${text(birthday.age)} ans`],
    ["Qui répond", isRelative ? join(["Un proche", birthday.respondentName], " : ") : birthday.respondent && "La personne fêtée"],
    ["Fête surprise", isRelative && one("yesNo", birthday.surprise)],
    ["Date", birthday.date ? frenchDate(birthday.date) : ""],
    ["Lieu", join([venue.name, venue.city], ", ")],
    ["Nombre d’invités", birthday.guestCount],
    ["Horaires", join([
      schedule.arrival && `invités à ${time(schedule.arrival)}`,
      schedule.dinner && `repas à ${time(schedule.dinner)}`,
      schedule.dancing && `danse à ${time(schedule.dancing)}`,
    ], ", ")],
    [names[0] ? `Arrivée surprise ${withDe(names[0])}` : "Arrivée surprise", isSurprise && time(schedule.surpriseEntrance)],
    ["Thème ou tenue", birthday.theme],
  ]);
  else section("mariage", "Le mariage", [
    ["Prénoms", join(names, " et ")],
    ["Date", wedding.date ? frenchDate(wedding.date) : ""],
    ["Lieu", join([venue.name, venue.city], ", ")],
    ["Nombre d’invités", wedding.guestCount],
    ["Horaires", join([
      schedule.cocktail && `cocktail à ${time(schedule.cocktail)}`,
      schedule.dinner && `dîner à ${time(schedule.dinner)}`,
      schedule.firstDance && `bal à ${time(schedule.firstDance)}`,
    ], ", ")],
    ["Cérémonie sur place", one("yesNo", ceremony.onSite)],
    ["Enceinte et micro pour la cérémonie", onSite && one("yesNo", ceremony.equipmentNeeded)],
    ["Précision sur la cérémonie", onSite && ceremony.notes],
  ]);

  const animations = object(answers.animations);
  const momentTitle = ({ type, label }) => (type === "guestOfHonourEntrance" && names[0]
    ? `L’arrivée ${withDe(names[0])}`
    : text(label) || MOMENT_TITLES[type] || MOMENT_TITLES.other);
  section("moments", "Les moments clés", list(answers.keyMoments).map(object).map((moment) => [
    momentTitle(moment),
    [track(moment.track), moment.notes,
      moment.trustDj === true && (isBirthday ? "Je vous fais confiance" : "On vous fait confiance"),
      moment.surpriseAfter === true && "Avec un enchaînement surprise juste après"],
  ]).concat(isBirthday ? [
    ["Discours, vidéo, jeu", animations.notes],
    ["Un micro", one("yesNo", animations.microphoneNeeded)],
  ] : []));

  const playlists = object(answers.playlists);
  section("incontournables", "Les incontournables", [
    ["Playlists", list(playlists.links).map(object).map((link) => join([link.notes, link.url], " : "))],
    ["À passer absolument", tracks(playlists.mustPlay)],
    ["Si possible", tracks(playlists.ifPossible)],
  ]);

  const blacklist = object(answers.blacklist);
  section("blacklist", "La blacklist", [
    ["Styles à éviter", many("avoid", blacklist.styles)],
    ["Morceaux interdits", tracks(blacklist.tracks)],
    ["Autre chose à éviter", blacklist.notes],
  ]);

  (isBirthday ? [0] : [0, 1]).forEach((i) => {
    const profile = object(list(answers.profiles)[i]);
    const memory = object(profile.memory);
    section(`profil-${i + 1}`, names[i] ? `Le profil musical ${withDe(names[i])}` : "Le profil musical", [
      ["Année de naissance", profile.birthYear],
      ["Lieu d’enfance", profile.grewUpIn],
      ["Radios de l’adolescence", join([...many("radios", profile.radios), profile.radiosOther], ", ")],
      ["Boîtes de nuit", list(profile.clubs).map(object).map((club) => join([
        join([club.name, club.city, club.years], ", "), join(tracks(club.tracks), " ; "),
      ], " : "))],
      ["Artistes préférés", join(list(profile.favoriteArtists), ", ")],
      ["Festivals et concerts", profile.concerts],
      ["Écoute en ce moment", profile.listensNow],
      ["Une chanson, un souvenir", [track(memory.track), memory.notes]],
    ]);
  });

  const guests = object(answers.guests);
  section("invites", "Les invités", [
    ["Âges", ["20-35", "35-50", "50-65", "65+"].map((range) => {
      const amount = one("amount", object(guests.ages)[range]);
      return amount && `${range === "65+" ? "65 ans et plus" : `${range} ans`} : ${amount.toLowerCase()}`;
    })],
    ["Des enfants", one("yesNo", guests.children)],
    ["Musiques du monde", join([...many("cultures", guests.musicalCultures), guests.musicalCulturesOther], ", ")],
    ["Groupes d’amis à faire réagir", guests.groups],
  ]);

  const mood = object(answers.mood);
  const part = (value, group) => {
    const { styles, energy } = object(value);
    return [many(group, styles).join(" · "), one("energy", energy) && `Énergie : ${one("energy", energy)}`];
  };
  section("ambiance", "L’ambiance", [
    [isBirthday ? "L’apéritif" : "Le cocktail", part(mood.cocktail, "calmStyles")],
    [isBirthday ? "Le repas" : "Le dîner", part(mood.dinner, "calmStyles")],
    ["La soirée", part(mood.party, "partyStyles")],
    ["Part de musique française", one("share", mood.frenchShare)],
    ["Décennies préférées", join(many("decades", mood.decades), ", ")],
    ["Fin de soirée", one("ending", mood.ending)],
  ]);

  section("mot-de-la-fin", "Le mot de la fin", [["Message", answers.finalNotes]]);
  return sections;
}
