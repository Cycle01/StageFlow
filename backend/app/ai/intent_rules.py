"""Local Romanian/English fallback parser, also used without Gemini in Emergency."""
import re
import unicodedata

from pydantic import ValidationError

from app.ai.schemas import Intent


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFD", text.casefold())
    return "".join(c for c in text if not unicodedata.combining(c))


NUMBERS = {"un": 1, "o": 1, "unul": 1, "una": 1, "one": 1, "doi": 2, "doua": 2, "two": 2,
           "trei": 3, "three": 3, "patru": 4, "four": 4, "cinci": 5, "five": 5, "sase": 6, "six": 6}
NUMBER = r"(?:\d+|" + "|".join(NUMBERS) + ")"
DIETS = {"vegan": "vegan[ai]?", "vegetarian": "vegetarian[ai]?|vegetarieni",
         "halal": "halal", "gluten_free": "fara gluten|gluten[ -]free"}
ALLERGENS = {
    "gluten": "gluten", "crustaceans": "crustaceans?|crustacee", "eggs": "eggs?|oua|ou",
    "fish": "fish|peste", "peanuts": "peanuts?|arahide", "soy": "soy|soia", "milk": "milk|lapte",
    "nuts": "nuts?|nuci|alune", "celery": "celery|telina", "mustard": "mustard|mustar",
    "sesame": "sesame|susan", "sulphites": "sulphites|sulfiti", "lupin": "lupin",
    "molluscs": "molluscs|moluste",
}
INTENTS = [
    ("emergency", "urgenta|ajutor|first aid|emergency|doctor|rau|dizzy|ametit[a]?|lesinat[a]?|ranit[a]?|hurt|pierdut[a]?|lost|unsafe|security|paza|overheated|faint|112|ambulanta|ambulance|medical help"),
    ("plan_night", "plan|planul|itinerar"),
    ("food_search", "manca|mancam|mananc|mancare|foame|eat|food|hungry|snack|drink|gustare|bautura"),
    ("transport", "shuttle|autobuz|autobuze|autobuzul|bus|buses|tren|gara|constanta|mamaia|costinesti|rideshare|taxi|uber|bolt|"
                  "otopeni|aeroport|aeroportul|airport|mangalia|eforie|neptun|olimp|saturn|venus|jupiter|tuzla|agigea|cap aurora|23 august|"
                  "navete?|microbuz|get home|go home|get back|ajung acasa|ma intorc|last bus|ultimul autobuz"),
    ("news", "news|noutati|noutate|ce e nou|ce mai e nou|ce s-a mai anuntat|anything new|what'?s new|whats new|anunt|anunturi|announcements?|announced|line ?-?up 2027|instagram|tiktok"),
    ("queue_status", "coada|queue|line|wait"),
    ("lineup_now", "cine canta|who is playing|who'?s on"),
    ("lineup_artist", "cand canta|when does|what time"),
    ("offers", "oferta|oferte|reducere|discounts?|offers?|deals?"),
    ("wallet_status", "cat mai am|buget|budget|how much do i have"),
    ("route", "unde e|unde este|unde sunt|cum ajung|where is|how do i get|where are"),
    ("smalltalk", "hello|hi|salut|buna"),
]


def number(value):
    return int(value) if value.isdigit() else NUMBERS[value]


def parse(message: str, hint: str | None = None) -> Intent:
    text = " ".join(normalize(message).split())

    def has(pattern):
        return re.search(r"\b(?:" + pattern + r")\b", text)

    if has("ce|unde|suntem|avem|mananc|mancam|cand|pana|coada|vreau|cat|ultimul|cum|cine|salut|buna|ajutor|buget|mancare|urgenta|rau|ametit[a]?|pierdut[a]?|paza|sunt|oferte|foame|ranit[a]?|lesinat[a]?|ambulanta|planul|noutati|anunturi"):
        lang = "ro"
    elif has("we|what|how|when|who|where|any|i|my|hello|hi|eat|food|hungry|help|please|dizzy|budget|queue|shuttle"):
        lang = "en"
    else:
        lang = "ro" if has("lei|fara|persoane") else hint or "en"
    kind = next((name for name, pattern in INTENTS if has(pattern)), "unknown")
    if kind in {"transport", "food_search"} and has("how do i get|cum ajung|unde e|where is") and has("bus station|the bus music spot|food court|food corner"):
        kind = "route"
    if kind == "emergency":
        topic = next((topic for topic, pattern in [
            ("heat", "dizzy|overheated|ametit[a]?|lesinat[a]?|heat|faint"),
            ("lost_person", "lost|pierdut[a]?"), ("security", "security|unsafe|paza"),
            ("medical", "doctor|hurt|ranit[a]?|rau|medical|112|ambulanta|ambulance"),
        ] if has(pattern)), "general")
        return Intent(language=lang, intent=kind, safety_topic=topic, poi_category="first_aid")
    group = has(rf"(?:suntem|we are|for|group of) ({NUMBER})|({NUMBER}) (?:persoane|of us|people)")
    size = number(group[1] or group[2]) if group else None
    budget = has(r"(\d+(?:[.,]\d+)?) (?:de )?(?:lei|ron)(?: (de persoana|fiecare|each|per person))?")
    # Euros (tourists, "I have 10 euros"): about 5 lei to the euro.
    euros = None if budget else has(r"(?:(\d+(?:[.,]\d+)?) ?(?:euro|euros|eur|€)|€ ?(\d+(?:[.,]\d+)?))(?: (de persoana|fiecare|each|per person))?")
    minutes = has(r"(\d+) (?:de )?(?:min|minutes?)")
    deadline = int(minutes[1]) if minutes else 30 if has("jumatate de ora|half an hour") else None
    diets, special = [], []
    for tag, pattern in DIETS.items():
        # "2 vegan", "un vegan", and "one of us is vegan" / "doi dintre noi sunt vegani".
        match = (has(rf"({NUMBER}) (?:of us|dintre noi) (?:is|are|e|este|sunt) (?:{pattern})")
                 or has(rf"(?:({NUMBER}) )?(?:{pattern})"))
        if match:
            if match[1] and (size or 1) > 1 and not has("toti|all"):
                special.append(dict(dietary=[tag], count=number(match[1])))
            else:
                diets.append(tag)
    avoid = []
    if has("allergy|allergic|allergies|alergie|alergic[a]?|avoid|without|fara|no"):
        avoid = [key for key, pattern in ALLERGENS.items() if has(pattern)]
    if kind in ("wallet_status", "unknown") and (diets or special or avoid or (size and (budget or euros))):
        kind = "food_search"
    poi = "water" if has("apa|water") else "toilets" if has("toaleta|toalete(le)?|wc|toilets?|bathroom") else None
    if poi and kind in ("unknown", "route"):
        kind = "poi"
    meal = "snack" if has("snack|gustare") else "drink" if has("drink|bautura") else "meal"
    try:
        return Intent(
            language=lang, intent=kind, group_size=size, dietary_all=diets, special_diners=special,
            avoid_allergens=avoid, meal_type=meal if kind == "food_search" else None,
            budget_lei=float(budget[1].replace(",", ".")) if budget
            else round(float((euros[1] or euros[2]).replace(",", ".")) * 5) if euros else None,
            budget_scope=("per_person" if budget[2] else "total") if budget
            else ("per_person" if euros[3] else "total") if euros else None,
            deadline_minutes=deadline, destination_hint="concert" if has("concert|show|set|incepe|starts") else None,
            poi_category=poi, zone_query=text if kind == "route" else None,
            vendor_query=text if kind == "queue_status" else None,
            artist_query=text if kind == "lineup_artist" else None,
            transport_query=text if kind == "transport" else None,
        )
    except ValidationError:
        return Intent(language=lang, intent="unknown")
