from app.ai import food_directory


def test_named_brand_returns_its_menu():
    data = food_directory.answer("what does KFC have?", "en", specific_only=True)
    assert data["results"][0]["type"] == "food_brand"
    assert data["results"][0]["name"] == "KFC"
    assert data["results"][0]["menu"]
    assert "not yet confirmed" in data["reply"]


def test_category_in_romanian_lists_real_stands():
    data = food_directory.answer("vreau shaorma", "ro", specific_only=True)
    names = [card["name"] for card in data["results"]]
    assert "Shaormeria Baneasa" in names
    assert data["reply"].startswith("Pentru shaorma")


def test_budget_too_low_says_so_and_names_the_cheapest():
    data = food_directory.answer("burger for 10 lei", "en", budget_bani=1000)
    assert "No NIBIRU stand" in data["reply"]
    assert len(data["results"]) == 1


def test_non_food_questions_are_left_alone():
    assert food_directory.answer("how much is a ticket?", "en", specific_only=True) is None
    assert food_directory.answer("where is the nearest toilet", "en", specific_only=True) is None
    assert food_directory.answer("what can I eat?", "en", specific_only=True) is None


def test_web_sourced_menu_is_called_approximate():
    data = food_directory.answer("what does Vitium Burgers have?", "en", specific_only=True)
    card = data["results"][0]
    assert card["name"] == "Vitium Burgers"
    assert card["menu_source"] == "web"
    assert card["menu"] and all(item["approx"] for item in card["menu"])
    assert "approximate" in data["reply"]
    assert "press-reported" not in data["reply"]


def test_press_menus_stay_the_source_of_truth():
    data = food_directory.directory()
    for brand in data["brands"]:
        if brand["menu_source"] == "press":
            assert not any(item.get("approx") for item in brand["menu"])
    kfc = food_directory.answer("what does KFC have?", "en", specific_only=True)
    assert kfc["results"][0]["menu_source"] == "press"
    assert "approximate" not in kfc["reply"]
