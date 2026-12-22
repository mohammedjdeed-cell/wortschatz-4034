// Cases for the spoken patient simulation (Fachsprachprüfung, Teil 1 + 2). Used by the app (list, form, checklist) and by
// api/sentences.js (the facts the AI patient plays and the review compares with), so the client only ever sends a case id.
// `facts` is what the patient knows, in the patient's own everyday words. `asks` are the questions they put to the doctor.

export const PATIENTS = [
  {
    id: "bauch", name: "Katarzyna Wojciechowski", title: "Frau Wojciechowski", sex: "f", complaint: "Bauchschmerzen", place: "Notaufnahme",
    facts: `Geboren am 14.03.2002, 1,68 m, 59 kg. Studentin (Architektur), lebt in einer WG in Krefeld, ledig, keine Kinder.
Beschwerden: Seit gestern Abend Bauchschmerzen. Erst rund um den Bauchnabel, seit heute früh rechts unten. Zuerst dumpf, jetzt stechend, 7 von 10. Beim Gehen und Husten schlimmer, im Liegen mit angezogenen Beinen besser. Der Buckel auf der Straße im Auto tat richtig weh.
Dazu: übel, einmal gebrochen heute Nacht, kein Appetit, 38,2 °C zu Hause gemessen. Seit gestern kein Stuhlgang. Wasserlassen normal. Kein Durchfall.
Letzte Regel vor zwei Wochen, nimmt die Pille, schwanger sei sie "sicher nicht".
Vorerkrankungen: Heuschnupfen. Als Kind die Mandeln raus. Sonst keine Operationen.
Medikamente: die Pille (Name fällt ihr nicht ein), heute Morgen eine Ibuprofen 400, half kaum.
Allergien: Penicillin, davon bekam sie als Kind Ausschlag, "so Quaddeln". Erwähnt es nur, wenn nach Allergien oder Unverträglichkeiten gefragt wird.
Genussmittel: raucht nur auf Partys, am Wochenende zwei, drei Bier, mit 19 ein paar Mal gekifft.
Familie: Mutter hat Gallensteine, Vater gesund, ein Bruder mit Morbus Crohn ("so eine Darmentzündung, die immer wiederkommt").`,
    asks: `"Muss ich operiert werden? Ich habe übermorgen eine wichtige Prüfung." und "Bleibt da eine große Narbe?"`,
    mood: "angespannt, hat Schmerzen, antwortet knapp",
  },
  {
    id: "brust", name: "Hans-Joachim Schlüter", title: "Herr Schlüter", sex: "m", complaint: "Druck auf der Brust", place: "Innere Medizin",
    facts: `Geboren am 02.09.1965, 1,76 m, 98 kg. Busfahrer, verheiratet, zwei erwachsene Töchter, wohnt im dritten Stock ohne Aufzug.
Beschwerden: Seit etwa drei Wochen ein Druck auf der Brust, "als ob einer draufsitzt". Kommt beim Treppensteigen und bei Kälte, geht nach fünf Minuten Ruhe weg. Zieht in den linken Arm und manchmal in den Unterkiefer. Heute Morgen zum ersten Mal in Ruhe, etwa 20 Minuten, 6 von 10. Deshalb hat ihn seine Frau hergeschickt.
Dazu: dabei kurzatmig und kalter Schweiß. Kein Fieber, kein Husten. Knöchel abends etwas dick. Schläft schlecht, muss nachts zweimal zur Toilette. Hat in einem Jahr sechs Kilo zugenommen.
Vorerkrankungen: "Zucker" seit acht Jahren, hoher Blutdruck, "das Cholesterin ist auch nicht so toll". Vor zwölf Jahren Leistenbruch operiert.
Medikamente: Metformin 1000 morgens und abends, Ramipril 5 morgens. Den Cholesterinsenker hat er selbst abgesetzt, weil er Muskelschmerzen bekam. Gibt das nur auf Nachfrage zu.
Allergien: keine Medikamente, aber Pflaster vertrage er nicht, da wird die Haut rot.
Genussmittel: raucht seit 40 Jahren, früher eine Schachtel am Tag, jetzt "nur noch" zehn Zigaretten. Jeden Abend ein, zwei Bier. Keine Drogen.
Familie: Vater mit 58 am Herzinfarkt gestorben, Mutter hatte einen Schlaganfall, lebt noch.`,
    asks: `"Ist das ein Herzinfarkt?" und "Darf ich weiter Bus fahren?"`,
    mood: "spielt alles herunter, eher gesprächig, schweift gern zu seiner Arbeit ab",
  },
  {
    id: "luft", name: "Friederike Achterberg", title: "Frau Achterberg", sex: "f", complaint: "Husten und Luftnot", place: "Innere Medizin",
    facts: `Geboren am 21.11.1954, 1,62 m, 66 kg. Rentnerin, früher Schneiderin, verwitwet, lebt allein mit einem Wellensittich, der Sohn wohnt in Kanada.
Beschwerden: Seit fünf Tagen Husten, erst trocken, jetzt mit Auswurf, "gelb-grün, heute sogar ein bisschen rostig". Seit vorgestern Luftnot, schon beim Anziehen. Beim tiefen Einatmen sticht es rechts, 5 von 10.
Dazu: Fieber bis 39,4 °C mit Schüttelfrost, nachts das Nachthemd durchgeschwitzt, sehr schlapp, kaum gegessen, trinkt wenig. Fühlt sich "ganz duselig" beim Aufstehen (schwindlig). Kein Blut im Stuhl, Wasserlassen selten und dunkel.
Vorgeschichte: Hatte vor zwei Wochen eine Erkältung. War vor drei Wochen eine Woche bei der Schwester im Pflegeheim zu Besuch.
Vorerkrankungen: Schilddrüsenunterfunktion, Osteoporose, vor vier Jahren Oberschenkelhals gebrochen, rechts, mit neuer Hüfte. Grauer Star an beiden Augen operiert.
Medikamente: L-Thyroxin 75 morgens nüchtern, Vitamin D, Hustensaft aus der Apotheke. Gegen Lungenentzündung nicht geimpft, gegen Grippe schon.
Allergien: verträgt keine Milch, bekommt Bauchgrummeln (Laktose). Medikamente vertrage sie alle.
Genussmittel: hat nie geraucht, zu Weihnachten ein Likörchen.
Familie: Mutter hatte Asthma, Vater ist an Lungenkrebs gestorben. Davor hat sie Angst, sagt es aber nur, wenn man nach Sorgen oder der Familie fragt.`,
    asks: `"Muss ich hierbleiben? Wer füttert dann meinen Hansi?" und "Ist das Krebs, Herr oder Frau Doktor?"`,
    mood: "freundlich, etwas ängstlich, hört schlecht und fragt ab und zu nach",
  },
  {
    id: "ruecken", name: "Dimitrios Papadopoulos", title: "Herr Papadopoulos", sex: "m", complaint: "Rückenschmerzen", place: "Neurochirurgie",
    facts: `Geboren am 30.06.1983, 1,83 m, 91 kg. Fliesenleger, selbstständig, verheiratet, drei Kinder.
Beschwerden: Vor vier Tagen beim Heben eines Fliesenpakets "ist mir was in den Rücken geschossen, wie ein Hexenschuss". Seitdem Schmerzen im unteren Rücken, die ins linke Bein ziehen, hinten runter bis in den kleinen Zeh. Brennend, wie Strom, 8 von 10. Beim Husten, Niesen und Sitzen schlimmer, im Liegen mit hochgelegten Beinen besser.
Dazu: Die Außenseite vom linken Fuß ist "wie eingeschlafen". Kann links schlecht auf den Zehenspitzen stehen. Wasserlassen und Stuhlgang normal, kein taubes Gefühl zwischen den Beinen (nur auf Nachfrage). Kein Fieber. Schläft kaum wegen der Schmerzen.
Vorerkrankungen: Vor zwei Jahren schon mal Rückenschmerzen, mit Krankengymnastik weggegangen. Magengeschwür vor fünf Jahren. Meniskus rechts operiert.
Medikamente: Diclofenac von seiner Frau, dreimal am Tag seit vier Tagen, seit gestern Sodbrennen. Sagt das mit dem Magen nur, wenn man danach fragt.
Allergien: Kontrastmittel, da wurde ihm heiß und es juckte überall.
Genussmittel: raucht 15 Zigaretten am Tag seit er 18 ist, trinkt am Wochenende Wein. Keine Drogen.
Familie: Vater hatte auch "was mit den Bandscheiben", Mutter hat Rheuma.`,
    asks: `"Wie lange falle ich aus? Ich bin selbstständig, ich kann mir das nicht leisten." und "Muss das unters Messer?"`,
    mood: "ungeduldig, macht sich Sorgen ums Geld, steht lieber als zu sitzen",
  },
  {
    id: "kopf", name: "Annegret Freytag", title: "Frau Freytag", sex: "f", complaint: "Kopfschmerzen", place: "Neurologie",
    facts: `Geboren am 08.01.1990, 1,71 m, 64 kg. Steuerfachangestellte, geschieden, eine Tochter (6).
Beschwerden: Seit heute Nacht heftige Kopfschmerzen, nur links, hinter dem Auge, pochend, 8 von 10. Solche Anfälle kennt sie seit der Jugend, meist einmal im Monat, seit dem Sommer fast jede Woche. Dauert einen ganzen Tag. Diesmal hält es schon 18 Stunden.
Dazu: Vorher sieht sie "so Zickzacklinien, die flimmern", etwa 20 Minuten lang. Licht und Lärm sind kaum auszuhalten. Übel, zweimal erbrochen. Heute war zum ersten Mal die rechte Hand für eine Viertelstunde kribbelig. Das hat ihr Angst gemacht. Kein Fieber, Nacken nicht steif, nicht gestürzt.
Auslöser: Stress im Büro, wenig Schlaf, Rotwein, kurz vor der Regel.
Vorerkrankungen: Niedriger Blutdruck, ihr wird schnell "schwarz vor Augen". Blinddarm mit 12 raus. Nach der Geburt eine Wochenbettdepression.
Medikamente: Schmerztabletten aus der Apotheke, "fast jeden zweiten Tag eine Thomapyrin". Nimmt seit einem Jahr die Pille. Das mit der Häufigkeit sagt sie nur, wenn man genau fragt.
Allergien: Nüsse, da schwillt die Lippe an. Nickel.
Genussmittel: raucht seit der Scheidung, etwa acht Zigaretten am Tag. Ein Glas Wein am Wochenende. Viel Kaffee, fünf Tassen.
Familie: Mutter und Oma hatten auch Migräne, Opa hatte einen Hirntumor.`,
    asks: `"Könnte das ein Tumor sein?" und "Darf ich die Tabletten weiter nehmen?"`,
    mood: "erschöpft, spricht leise, bittet darum, das Licht zu dimmen",
  },
  {
    id: "flanke", name: "Jürgen Quackernack", title: "Herr Quackernack", sex: "m", complaint: "Schmerzen in der Seite", place: "Notaufnahme",
    facts: `Geboren am 17.05.1974, 1,79 m, 84 kg. Koch in einer Kantine, lebt mit seinem Lebensgefährten zusammen, keine Kinder.
Beschwerden: Seit vier Stunden wahnsinnige Schmerzen in der rechten Seite, hinten unter den Rippen. Kommen in Wellen, dazwischen erträglich. Ziehen in die Leiste und in den Hoden. In der Spitze 10 von 10, "schlimmer als alles bisher". Kann nicht stillliegen, läuft umher.
Dazu: Übel, einmal gespuckt. Muss dauernd aufs Klo, es kommt wenig, und es war "so rötlich wie Himbeersaft". Kein Fieber, aber Frösteln. Stuhlgang normal.
Hat in den letzten Tagen bei der Hitze in der Küche kaum getrunken.
Vorerkrankungen: Gicht, der große Zeh war zweimal dick. Vor sechs Jahren schon mal ein Stein links, "der kam von selbst raus". Bluthochdruck. Polypen in der Nase operiert.
Medikamente: Allopurinol 300, aber "wenn ich dran denke". Amlodipin 5. Vorhin eine Buscopan.
Allergien: Novalgin, da ist ihm mal der Kreislauf zusammengesackt. Sagt es nur, wenn nach Allergien oder Unverträglichkeiten gefragt wird.
Genussmittel: Nichtraucher seit zehn Jahren, davor 20 Jahre eine Schachtel. Täglich zwei Feierabendbier. Keine Drogen.
Familie: Vater hatte Nierensteine, Bruder ist an der Dialyse, weiß aber nicht genau warum.`,
    asks: `"Können Sie mir nicht erst mal was gegen die Schmerzen geben?" (fragt das schon früh) und "Kommt der Stein wieder von allein raus?"`,
    mood: "hat starke Schmerzen, wird ungehalten, wenn es lange dauert, bleibt aber höflich",
  },
];
/** Age today, from the birth date at the start of the facts. */
export function ageOf(p, now = new Date()) {
  const [, d, m, y] = /Geboren am (\d+)\.(\d+)\.(\d+)/.exec(p.facts).map(Number);
  return now.getFullYear() - y - (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d) ? 1 : 0);
}
export const patientById = (id) => PATIENTS.find((p) => p.id === id) || null;

/** What a complete history covers; the review marks each one ja / teils / nein. */
export const TOPICS = [
  ["begruessung", "Begrüßung und Vorstellung"],
  ["person", "Name, Alter, Größe, Gewicht"],
  ["beschwerden", "Aktuelle Beschwerden: Ort, Art, Beginn, Stärke"],
  ["begleit", "Begleitsymptome"],
  ["vegetativ", "Appetit, Schlaf, Stuhlgang, Wasserlassen, Fieber"],
  ["vorerkrankungen", "Vorerkrankungen und Operationen"],
  ["medikamente", "Medikamente"],
  ["allergien", "Allergien und Unverträglichkeiten"],
  ["genussmittel", "Genussmittel und Drogen"],
  ["sozial", "Beruf und Lebenssituation"],
  ["familie", "Erkrankungen in der Familie"],
  ["verdacht", "Verdacht verständlich erklärt"],
  ["vorgehen", "Untersuchungen und Behandlung erklärt"],
  ["fragen", "Fragen des Patienten beantwortet"],
];

/** The write-up. Headings follow the sample form of the Ärztekammer Nordrhein (muster-anamnesebogen-2022.pdf);
    "anamnese" is our addition, because the sample's free-text part for the current history has no heading of its own. */
export const DOC_FIELDS = [
  ["patient", "Patient/Patientin", "Vorname, Name, Geburtsdatum", 1],
  ["grund", "Aufnahmegrund/Diagnose", "stichwortartig", 2],
  ["anamnese", "Aktuelle Anamnese, Vorerkrankungen, Medikamente", "ganze Sätze", 7],
  ["allergien", "Allergien/Unverträglichkeiten", "", 2],
  ["genussmittel", "Genussmittel/Drogen", "", 2],
  ["sozial", "Sozialanamnese", "", 2],
  ["familie", "Familienanamnese", "", 2],
  ["verdacht", "Verdachtsdiagnose, Differentialdiagnose, weitere Diagnostik, Therapievorschläge", "Fachwörter, wo möglich", 5],
];
