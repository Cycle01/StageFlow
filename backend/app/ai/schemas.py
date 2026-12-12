"""Request and intent validation for MAP sections 5.5, 5.6 and 6.5."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.modules.food.schemas import Allergen, Diet, Meal, SpecialDiner

Language = Literal["ro", "en"]


class Profile(BaseModel):
    dietary: list[Diet] | None = None
    favorite_artist_ids: list[str] | None = None


class ChatRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    message: str = Field(min_length=1, max_length=500)
    mode: Literal["copilot", "planner", "emergency"] = "copilot"
    zone_id: str
    demo_prompt_id: str | None = None
    language_hint: Language | None = None
    wallet_access: bool = False
    profile: Profile | None = None


class IntentDiner(SpecialDiner):
    model_config = ConfigDict(extra="forbid")


class Intent(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    language: Language
    intent: Literal["food_search", "queue_status", "route", "poi", "lineup_now",
                    "lineup_artist", "transport", "offers", "plan_night", "wallet_status",
                    "emergency", "news", "smalltalk", "unknown"]
    transcript: str | None = None
    group_size: int | None = Field(None, ge=1, le=20)
    budget_lei: float | None = Field(None, ge=0)
    budget_scope: Literal["total", "per_person"] | None = None
    dietary_all: list[Diet] = Field(default_factory=list)
    special_diners: list[IntentDiner] = Field(default_factory=list)
    avoid_allergens: list[Allergen] = Field(default_factory=list)
    meal_type: Meal | None = None
    deadline_minutes: int | None = Field(None, ge=1)
    destination_hint: Literal["concert", "artist", "zone"] | None = None
    artist_query: str | None = None
    zone_query: str | None = None
    vendor_query: str | None = None
    poi_category: Literal["water", "toilets", "first_aid", "security", "shuttle_stop", "rideshare"] | None = None
    transport_query: str | None = None
    safety_topic: Literal["medical", "general", "heat", "lost_person", "security"] | None = None

    @model_validator(mode="after")
    def check_counts(self):
        if sum(d.count for d in self.special_diners) > (self.group_size or 1):
            raise ValueError("Too many special diners")
        return self
