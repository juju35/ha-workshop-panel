"""Texts of the notifications, in the language of Home Assistant (English when it has none)."""

from __future__ import annotations

from typing import Any

# key → (title, message) per language; {machine}, {job}, {name}, {grams} are filled in.
TEXTS: dict[str, dict[str, tuple[str, str]]] = {
    "en": {
        "finished": ("{machine}: job finished", "{job} is done."),
        "failed": ("{machine}: job failed", "{job} stopped with an error."),
        "low_stock": ("Low stock", "{name}: {grams} g left."),
    },
    "fr": {
        "finished": ("{machine} : travail terminé", "{job} est terminé."),
        "failed": ("{machine} : échec", "{job} s'est arrêté sur une erreur."),
        "low_stock": ("Stock faible", "{name} : il reste {grams} g."),
    },
    "de": {
        "finished": ("{machine}: Auftrag fertig", "{job} ist fertig."),
        "failed": ("{machine}: Auftrag fehlgeschlagen", "{job} wurde mit einem Fehler beendet."),
        "low_stock": ("Geringer Bestand", "{name}: noch {grams} g."),
    },
    "es": {
        "finished": ("{machine}: trabajo terminado", "{job} ha terminado."),
        "failed": ("{machine}: trabajo fallido", "{job} se detuvo con un error."),
        "low_stock": ("Stock bajo", "{name}: quedan {grams} g."),
    },
    "it": {
        "finished": ("{machine}: lavoro terminato", "{job} è terminato."),
        "failed": ("{machine}: lavoro non riuscito", "{job} si è fermato con un errore."),
        "low_stock": ("Scorta bassa", "{name}: restano {grams} g."),
    },
    "nl": {
        "finished": ("{machine}: taak klaar", "{job} is klaar."),
        "failed": ("{machine}: taak mislukt", "{job} is gestopt met een fout."),
        "low_stock": ("Lage voorraad", "{name}: nog {grams} g."),
    },
    "pt": {
        "finished": ("{machine}: trabalho concluído", "{job} está concluído."),
        "failed": ("{machine}: trabalho falhou", "{job} parou com um erro."),
        "low_stock": ("Stock baixo", "{name}: restam {grams} g."),
    },
    "pl": {
        "finished": ("{machine}: zadanie zakończone", "{job} zostało zakończone."),
        "failed": ("{machine}: zadanie nieudane", "{job} zatrzymało się z błędem."),
        "low_stock": ("Niski stan", "{name}: zostało {grams} g."),
    },
    "sr": {
        "finished": ("{machine}: посао завршен", "{job} је завршен."),
        "failed": ("{machine}: посао није успео", "{job} се зауставио са грешком."),
        "low_stock": ("Мале залихе", "{name}: остало је {grams} g."),
    },
    "sr-Latn": {
        "finished": ("{machine}: posao završen", "{job} je završen."),
        "failed": ("{machine}: posao nije uspeo", "{job} se zaustavio sa greškom."),
        "low_stock": ("Male zalihe", "{name}: ostalo je {grams} g."),
    },
    "ro": {
        "finished": ("{machine}: lucrare terminată", "{job} s-a terminat."),
        "failed": ("{machine}: lucrare eșuată", "{job} s-a oprit cu o eroare."),
        "low_stock": ("Stoc redus", "{name}: au rămas {grams} g."),
    },
    "da": {
        "finished": ("{machine}: job færdigt", "{job} er færdigt."),
        "failed": ("{machine}: job mislykkedes", "{job} stoppede med en fejl."),
        "low_stock": ("Lav beholdning", "{name}: {grams} g tilbage."),
    },
    "sv": {
        "finished": ("{machine}: jobbet klart", "{job} är klart."),
        "failed": ("{machine}: jobbet misslyckades", "{job} stoppade med ett fel."),
        "low_stock": ("Lågt lager", "{name}: {grams} g kvar."),
    },
    "bg": {
        "finished": ("{machine}: задачата е завършена", "{job} е готово."),
        "failed": ("{machine}: неуспешна задача", "{job} спря с грешка."),
        "low_stock": ("Ниска наличност", "{name}: остават {grams} g."),
    },
    "ru": {
        "finished": ("{machine}: задание завершено", "{job} готово."),
        "failed": ("{machine}: ошибка задания", "{job} остановлено с ошибкой."),
        "low_stock": ("Мало запаса", "{name}: осталось {grams} g."),
    },
    "uk": {
        "finished": ("{machine}: завдання завершено", "{job} готово."),
        "failed": ("{machine}: помилка завдання", "{job} зупинено з помилкою."),
        "low_stock": ("Мало запасу", "{name}: залишилося {grams} g."),
    },
    "hu": {
        "finished": ("{machine}: a munka kész", "{job} elkészült."),
        "failed": ("{machine}: sikertelen munka", "{job} hibával leállt."),
        "low_stock": ("Alacsony készlet", "{name}: {grams} g maradt."),
    },
    "sk": {
        "finished": ("{machine}: úloha dokončená", "{job} je hotová."),
        "failed": ("{machine}: úloha zlyhala", "{job} sa zastavila s chybou."),
        "low_stock": ("Nízka zásoba", "{name}: zostáva {grams} g."),
    },
    "cs": {
        "finished": ("{machine}: úloha dokončena", "{job} je hotová."),
        "failed": ("{machine}: úloha selhala", "{job} se zastavila s chybou."),
        "low_stock": ("Nízká zásoba", "{name}: zbývá {grams} g."),
    },
    "sl": {
        "finished": ("{machine}: opravilo končano", "{job} je končano."),
        "failed": ("{machine}: opravilo ni uspelo", "{job} se je ustavilo z napako."),
        "low_stock": ("Nizka zaloga", "{name}: ostalo je {grams} g."),
    },
    "lv": {
        "finished": ("{machine}: darbs pabeigts", "{job} ir pabeigts."),
        "failed": ("{machine}: darbs neizdevās", "{job} apstājās ar kļūdu."),
        "low_stock": ("Mazs krājums", "{name}: atlikuši {grams} g."),
    },
    "el": {
        "finished": ("{machine}: η εργασία ολοκληρώθηκε", "Το {job} ολοκληρώθηκε."),
        "failed": ("{machine}: η εργασία απέτυχε", "Το {job} σταμάτησε με σφάλμα."),
        "low_stock": ("Χαμηλό απόθεμα", "{name}: απομένουν {grams} g."),
    },
}


def notify_text(language: str | None, key: str, **values: Any) -> tuple[str, str]:
    lang = language or "en"
    table = TEXTS.get(lang) or TEXTS.get(lang.split("-")[0]) or TEXTS["en"]
    title, message = table.get(key) or TEXTS["en"][key]
    if not values.get("job"):
        values["job"] = values.get("machine", "")
    return title.format(**values), message.format(**values)
