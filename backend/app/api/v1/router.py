from fastapi import APIRouter
from app.api.v1 import (
    admin,
    auth,
    events,
    exchange,
    hub_requests,
    hubs,
    notifications,
    skills,
    teacher,
    tests_exam,
    uploads,
    users,
    videos,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(skills.router)
api_router.include_router(videos.router)
api_router.include_router(exchange.router)
api_router.include_router(hubs.router)
api_router.include_router(hub_requests.router)
api_router.include_router(teacher.router)
api_router.include_router(tests_exam.router)
api_router.include_router(events.router)
api_router.include_router(notifications.router)
api_router.include_router(uploads.router)
api_router.include_router(admin.router)
