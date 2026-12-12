from app.ai.solver import choose_items, deadline_details, diner_requirements, discounted_price
from app.modules.food.schemas import FoodConstraints, SpecialDiner


def test_discount_rounds_down_per_unit():
    assert [discounted_price(p, 20) for p in (1400, 1600, 1001)] == [1120, 1280, 800]


def test_profile_only_applies_to_first_diner_without_explicit_diet():
    q = FoodConstraints(zone_id="food_west", group_size=3)
    assert diner_requirements(q, ["vegan"]) == [{"vegan"}, set(), set()]
    q.dietary_all = ["vegetarian"]
    q.special_diners = [SpecialDiner(dietary=["gluten_free"], count=1),
                        SpecialDiner(dietary=["halal"], count=1)]
    assert diner_requirements(q, ["vegan"]) == [
        {"vegetarian", "gluten_free"}, {"vegetarian", "halal"}, {"vegetarian"}
    ]


def test_discount_tie_uses_menu_order_and_merges_quantities():
    item = dict(name="meal", price_bani=1001, dietary_tags=[], allergens=[])
    picks = choose_items([dict(item, id="a", sort_order=2, price_bani=1000),
                          dict(item, id="b", sort_order=1)], [set(), set()], [], 20)
    assert len(picks) == 1
    assert picks[0]["menu_item_id"] == "b" and picks[0]["quantity"] == 2


def test_deadline_boundaries_allow_exact_arrival():
    q = FoodConstraints(zone_id="main_stage", deadline_minutes=24)
    assert deadline_details(q, 10, 4)["eat_mode"] == "sit"
    q.deadline_minutes = 14
    assert deadline_details(q, 10, 4)["eat_mode"] == "walk"
    assert deadline_details(q, 10, 4)["slack_minutes"] == 0
