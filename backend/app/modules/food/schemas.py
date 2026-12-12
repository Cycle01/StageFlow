"""Food search query parsing and reusable, normalized constraints (MAP §5.4)."""
from typing import Annotated, Literal

from fastapi import Query
from pydantic import BaseModel, Field, ValidationError, model_validator

from app.core import config
from app.core.errors import ApiError

Diet = Literal["vegan", "vegetarian", "halal", "gluten_free"]
Allergen = Literal["gluten", "crustaceans", "eggs", "fish", "peanuts", "soy", "milk",
                   "nuts", "celery", "mustard", "sesame", "sulphites", "lupin", "molluscs"]
Meal = Literal["meal", "snack", "drink", "any"]
Sort = Literal["fastest_total", "lowest_price", "shortest_queue"]


class SpecialDiner(BaseModel):
    dietary: list[Diet] = Field(min_length=1)
    count: int = Field(ge=1, le=20)


class SearchOptions(BaseModel):
    zone_id: str = Field(min_length=1)
    group_size: int = Field(default=1, ge=1, le=20)
    budget_bani: int | None = Field(default=None, ge=0)
    meal_type: Meal = "meal"
    deadline_minutes: int | None = Field(default=None, ge=0)
    destination_zone_id: str | None = None
    offers_only: bool = False
    short_queue_only: bool = False
    sort: Sort = "fastest_total"
    limit: int = Field(default=10, ge=1, le=12)
    record: bool = False


class FoodConstraints(SearchOptions):
    dietary_all: list[Diet] = Field(default_factory=list)
    special_diners: list[SpecialDiner] = Field(default_factory=list)
    avoid_allergens: list[Allergen] = Field(default_factory=list)

    @model_validator(mode="after")
    def check_counts(self):
        if sum(d.count for d in self.special_diners) > self.group_size:
            raise ValueError("Special diners exceed group size.")
        return self

    def for_ai(self) -> "FoodConstraints":
        """AI callers record their own source after selecting a recommendation."""
        return self.model_copy(update={"limit": min(self.limit, config.MAX_AI_FOOD_CARDS),
                                       "record": False})


class FoodQuery(SearchOptions):
    dietary: str = ""
    special_diners: str = ""
    avoid_allergens: str = ""


def parse_query(query: Annotated[FoodQuery, Query()]) -> FoodConstraints:
    fields = query.model_dump(exclude={"dietary", "special_diners", "avoid_allergens"})
    special = []
    for entry in query.special_diners.split(",") if query.special_diners else []:
        tags, _, count = entry.partition(":")
        # A literal '+' in a URL is decoded to a space.
        if not count.isdecimal():
            raise ApiError("validation_error", "Expected tag:count.", 422, field="special_diners")
        special.append({"dietary": tags.replace(" ", "+").split("+"), "count": count})
    try:
        return FoodConstraints(
            **fields, special_diners=special,
            dietary_all=query.dietary.split(",") if query.dietary else [],
            avoid_allergens=query.avoid_allergens.split(",") if query.avoid_allergens else [],
        )
    except ValidationError as exc:
        error = exc.errors()[0]
        field = error["loc"][0] if error["loc"] else "special_diners"
        raise ApiError("validation_error", error["msg"], 422,
                       field="dietary" if field == "dietary_all" else field) from exc
