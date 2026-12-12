"""STAGEFLOW backend: app factory, CORS, gzip, error envelope, router registration, services wiring.

Run locally:  npm run dev:backend   (exactly ONE uvicorn worker: caches and the clock live in-process)
"""

from __future__ import annotations

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from app.ai.load import RoutedLoadServiceImpl
from app.ai.router import router as ai_router
from app.core import config, contracts
from app.core.cache import LiveCacheImpl
from app.core.clock import ClockServiceImpl
from app.core.db import get_db
from app.core.errors import install_error_handlers
from app.core.pack import pack
from app.modules.food.router import router as food_router
from app.modules.lineup.router import router as lineup_router
from app.modules.live.router import router as live_router
from app.modules.locations.router import router as locations_router
from app.modules.news.router import router as news_router
from app.modules.news.service import NewsService
from app.modules.organizer.router import router as organizer_router
from app.modules.organizer.service import OfferService
from app.modules.plans.router import router as plans_router
from app.modules.queues.brands import organizer_router as organizer_queue_router
from app.modules.queues.brands import router as brand_queues_router
from app.modules.queues.router import router as queues_router
from app.modules.queues.service import QueueService
from app.modules.transport.router import router as transport_router
from app.modules.wallet.router import router as wallet_router

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

API_PREFIX = "/api/v1"


def wire_services() -> contracts.Services:
    """Assign ``contracts.services`` exactly once (MAP.md §3.4)."""
    queues = QueueService()
    services = contracts.Services(
        clock=ClockServiceImpl(get_db),
        queues=queues,
        offers=OfferService(),
        news=NewsService(),
        routed_load=RoutedLoadServiceImpl(get_db, lambda: pack.vendors, queues.get_effective_queues),
        live_cache=LiveCacheImpl(),
    )
    contracts.services = services
    return services


def create_app() -> FastAPI:
    pack.load(get_db)
    wire_services()

    app = FastAPI(title="STAGEFLOW API", version=config.PACK_VERSION)
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.CORS_ALLOW_ORIGINS or ["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )
    install_error_handlers(app)

    for router in (
        live_router,
        lineup_router,
        locations_router,
        food_router,
        transport_router,
        queues_router,
        brand_queues_router,
        wallet_router,
        news_router,
        plans_router,
        organizer_router,
        organizer_queue_router,
        ai_router,
    ):
        app.include_router(router, prefix=API_PREFIX)

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {"is_demo": True, "service": "stageflow", "health": f"{API_PREFIX}/health"}

    return app


app = create_app()
