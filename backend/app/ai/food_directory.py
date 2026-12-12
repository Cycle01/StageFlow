"""Real NIBIRU food knowledge for the AI copilot.

The festival pack only knows the demo stands, so food questions used to be answered with made-up places.
This module answers them from the official NIBIRU stand list and the press-reported menus (plus, for brands the press
never priced, the brands' own restaurant prices on delivery apps, flagged approx and called approximate in the reply)
(app/ai/data/food_directory.json, built by mobile/scripts/build-food-directory.mjs from shared/data).
Prices are not verified by the stands yet; every reply says so.
"""
import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

DATA_FILE = Path(__file__).parent / "data" / "food_directory.json"

# Words people use for each category, in English and Romanian (without diacritics).
KEYWORDS = {
    "burgers": ["burger", "burgers", "burgeri", "hamburger"],
    "pizza": ["pizza", "pizze", "pizzas"],
    "chicken": ["chicken", "pui", "crispy", "aripioare", "wings", "strips"],
    "mexican": ["taco", "tacos", "burrito", "nachos", "mexican", "mexicana"],
    "greek": ["gyros", "greek", "grecesc", "greceasca", "pita", "souvlaki", "tzatziki"],
    "asian": ["noodle", "noodles", "asian", "asiatic", "asiatica", "sushi", "bao", "wok", "ramen", "japanese"],
    "shaorma": ["shaorma", "shawarma", "doner", "kebab", "kebap", "pljeskavica"],
    "grill": ["bbq", "mici", "grill", "gratar", "porc", "pulled pork", "barbecue"],
    "desserts": ["dessert", "desert", "ice cream", "inghetata", "waffle", "waffles", "vafe", "donut", "donuts",
                 "gogoasa", "gogosi", "clatite", "baklava", "popcorn", "dulce", "sweet", "cannoli"],
    "coffee": ["coffee", "cafea", "espresso", "latte", "cappuccino", "limonada", "lemonade"],
    "drinks": ["beer", "bere", "cocktail", "cocktails", "bautura", "bauturi", "drink", "drinks", "wine", "vin", "bar"],
    "street": ["cartofi", "fries", "street food", "macaroni", "paste"],
}
# Clearly about food even without a category word ("cost" or "lei" alone could be about tickets).
GENERIC_FOOD = ["eat", "food", "hungry", "mancare", "mananc", "manca", "mananca", "foame", "restaurant", "menu", "meniu"]


RO_LABEL = {"burgers": "burgeri", "chicken": "pui", "mexican": "mâncare mexicană", "greek": "mâncare grecească",
            "asian": "mâncare asiatică", "grill": "grătar", "desserts": "desert", "coffee": "cafea", "drinks": "băuturi",
            "street": "street food", "shaorma": "shaorma și doner", "pizza": "pizza"}


def norm(text: str) -> str:
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return " " + re.sub(r"[^a-z0-9]+", " ", text).strip() + " "


@lru_cache(maxsize=1)
def directory() -> dict:
    with DATA_FILE.open(encoding="utf-8") as handle:
        data = json.load(handle)
    for brand in data["brands"]:
        names = {norm(brand["name"]), norm(brand["name"].replace("'", "")), norm(re.sub(r"\s*·.*$", "", brand["name"]))}
        names.add(norm(brand["name"].replace(" ", "")))
        brand["_names"] = [n for n in names if len(n.strip()) >= 3]
        food = [i["price_bani"] for i in brand["menu"] if i["category"] != "drink"]
        # "From" price: the cheapest thing to eat (a bottle of water is not a meal); drinks places use drinks.
        brand["_from"] = min(food) if food else brand["price_min"]
    return data


def _lei(bani: int) -> str:
    return f"{bani // 100} RON" if bani % 100 == 0 else f"{bani / 100:.2f} RON"


def _card(brand: dict, cats: dict, language: str) -> dict:
    category = cats[brand["category"]]
    ro = language == "ro"
    return dict(
        type="food_brand", brand_id=brand["id"], name=brand["name"], category=brand["category"],
        category_label=category["label"], emoji=category["emoji"], badge=brand["badge"], palette=brand["palette"],
        price_min_bani=brand["_from"], price_max_bani=brand["price_max"], stands=len(brand["positions"]),
        menu=[dict(name=item["name"], category=item["category"], price_bani=item["price_bani"], approx=bool(item.get("approx")))
              for item in brand["menu"]],
        menu_source=brand.get("menu_source"),
        verified=False,
        actions=[dict(type="open_menu", vendor_id=brand["id"], label="Meniu" if ro else "Menu")],
    )


def answer(text: str, language: str, budget_bani: int | None = None, group_size: int = 1, generic: bool = False,
           specific_only: bool = False) -> dict | None:
    """Cards + reply for a food question, or None when the question is not about food at NIBIRU."""
    data = directory()
    brands, cats = data["brands"], data["categories"]
    t = norm(text)
    ro = language == "ro"
    per_person = budget_bani // max(group_size, 1) if budget_bani else None

    named = [b for b in brands if any(name in t for name in b["_names"])]
    wanted = [cat for cat, words in KEYWORDS.items() if any(norm(w) in t for w in words)]
    if not named and not wanted and (specific_only or not (generic or any(norm(w) in t for w in GENERIC_FOOD))):
        return None

    if named:
        picks = named[:3]
    else:
        pool = [b for b in brands if b["category"] in wanted] if wanted else [b for b in brands if b["category"] not in {"drinks", "coffee"}]
        if per_person:
            fits = [b for b in pool if b["_from"] is not None and b["_from"] <= per_person]
            if not fits:
                cheapest = min((b for b in pool if b["_from"] is not None), key=lambda b: b["_from"], default=None)
                reply = (f"Niciun stand NIBIRU cu prețuri cunoscute nu are ceva de mâncare sub {_lei(per_person)} de persoană."
                         if ro else f"No NIBIRU stand with known prices has food under {_lei(per_person)} per person.")
                if cheapest:
                    reply += (f" Cel mai ieftin: {cheapest['name']}, de la {_lei(cheapest['_from'])}." if ro
                              else f" Cheapest: {cheapest['name']}, from {_lei(cheapest['_from'])}.")
                return dict(results=[_card(cheapest, cats, language)] if cheapest else [], reply=reply)
            pool = fits
        # Stands with a known menu first, then the cheapest.
        pool.sort(key=lambda b: (not b["menu"], b["_from"] if b["_from"] is not None else 10**9, b["name"]))
        picks = pool[:4]

    if not picks:
        reply = (f"Niciun stand NIBIRU cu prețuri cunoscute nu se încadrează în {_lei(per_person)} de persoană."
                 if ro else f"No NIBIRU stand with known prices fits {_lei(per_person)} per person.")
        return dict(results=[], reply=reply)

    parts = []
    for b in picks:
        price = (f"de la {_lei(b['_from'])}" if ro else f"from {_lei(b['_from'])}") if b["_from"] is not None else (
            "meniu nepublicat" if ro else "menu not published")
        parts.append(f"{b['name']} ({price})")
    if named and named[0]["menu"]:
        b = named[0]
        items = ", ".join(f"{i['name']} {_lei(i['price_bani'])}" for i in b["menu"][:4])
        reply = (f"{b['name']} la NIBIRU: {items}." if ro else f"{b['name']} at NIBIRU: {items}.")
    else:
        label = ", ".join((RO_LABEL.get(c) if ro else None) or cats[c]["label"].lower() for c in wanted) if wanted else ("mâncare" if ro else "food")
        reply = (f"Pentru {label} la NIBIRU: " if ro else f"For {label} at NIBIRU: ") + "; ".join(parts) + "."
    web = any(b.get("menu_source") == "web" for b in picks)
    if web:
        reply += (" Unele prețuri sunt aproximative: sunt prețurile restaurantelor din aplicațiile de livrare, nu de la standurile NIBIRU."
                  if ro else " Some prices are approximate: they are the brands' restaurant prices on delivery apps, not NIBIRU stand prices.")
    if not web or any(b.get("menu_source") == "press" for b in picks):
        reply += (" Prețurile sunt raportate de presă pentru 2026 și nu sunt confirmate de standuri; verifică la stand."
                  if ro else " Prices are press-reported for 2026 and not yet confirmed by the stands, so check at the stand.")
    else:
        reply += " Verifică la stand." if ro else " Check at the stand."
    return dict(results=[_card(b, cats, language) for b in picks], reply=reply)
