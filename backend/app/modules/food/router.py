"""Smart Finder food search (MAP §5.4)."""
from uuid import UUID

from fastapi import APIRouter, Depends

from app.core.auth import require_persona
from app.modules.food.schemas import FoodConstraints, parse_query
from app.modules.food.service import search_food

router = APIRouter(prefix="/food", tags=["food"])


@router.get("/search")
def food_search(persona_id: UUID = Depends(require_persona),
                query: FoodConstraints = Depends(parse_query)) -> dict:
    return search_food(query, persona_id)
