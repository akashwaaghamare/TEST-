from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")


# ============ MODELS ============

def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Settings(BaseModel):
    gsm_number: str = ""
    cmd_on: str = "MOTOR ON"
    cmd_off: str = "MOTOR OFF"
    cmd_status: str = "STATUS"
    cmd_auto_on: str = "AUTO ON"
    cmd_auto_off: str = "AUTO OFF"
    overcurrent_limit: float = 10.0
    dry_run_protection: bool = True
    auto_switch_enabled: bool = False


class SettingsUpdate(BaseModel):
    gsm_number: Optional[str] = None
    cmd_on: Optional[str] = None
    cmd_off: Optional[str] = None
    cmd_status: Optional[str] = None
    cmd_auto_on: Optional[str] = None
    cmd_auto_off: Optional[str] = None
    overcurrent_limit: Optional[float] = None
    dry_run_protection: Optional[bool] = None
    auto_switch_enabled: Optional[bool] = None


class MotorState(BaseModel):
    running: bool = False
    current_amps: float = 0.0
    voltage: float = 230.0
    last_updated: str = Field(default_factory=utc_now_iso)
    signal_strength: int = 0  # 0-5
    online: bool = False


class MotorStateUpdate(BaseModel):
    running: Optional[bool] = None
    current_amps: Optional[float] = None
    voltage: Optional[float] = None
    signal_strength: Optional[int] = None
    online: Optional[bool] = None


class LogEntry(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    timestamp: str = Field(default_factory=utc_now_iso)
    event: str  # "motor_on" | "motor_off" | "timer_triggered" | "auto_switch" | "error" | "sms_sent"
    source: str  # "sms" | "timer" | "auto" | "manual" | "system"
    message: str
    current_amps: Optional[float] = None


class LogCreate(BaseModel):
    event: str
    source: str
    message: str
    current_amps: Optional[float] = None


class Timer(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    label: str
    action: str  # "start" | "stop"
    delay_seconds: int  # delay from created_at
    created_at: str = Field(default_factory=utc_now_iso)
    fire_at: str
    enabled: bool = True
    fired: bool = False


class TimerCreate(BaseModel):
    label: str
    action: str
    delay_seconds: int


class TimerUpdate(BaseModel):
    enabled: Optional[bool] = None
    fired: Optional[bool] = None


class MotorAction(BaseModel):
    action: str  # "start" | "stop" | "auto_on" | "auto_off"
    source: str = "manual"


# ============ HELPERS ============

async def get_or_init_settings() -> dict:
    doc = await db.settings.find_one({"_id": "global"}, {"_id": 0})
    if not doc:
        s = Settings().model_dump()
        await db.settings.insert_one({"_id": "global", **s})
        return s
    return doc


async def get_or_init_state() -> dict:
    doc = await db.motor_state.find_one({"_id": "global"}, {"_id": 0})
    if not doc:
        s = MotorState().model_dump()
        await db.motor_state.insert_one({"_id": "global", **s})
        return s
    return doc


async def add_log(event: str, source: str, message: str, current_amps: Optional[float] = None):
    entry = LogEntry(event=event, source=source, message=message, current_amps=current_amps)
    await db.logs.insert_one(entry.model_dump())
    return entry


# ============ ROUTES ============

@api_router.get("/")
async def root():
    return {"message": "AgroMotor GSM API", "status": "ok"}


# Settings
@api_router.get("/settings", response_model=Settings)
async def get_settings():
    s = await get_or_init_settings()
    return Settings(**s)


@api_router.put("/settings", response_model=Settings)
async def update_settings(payload: SettingsUpdate):
    update_data = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not update_data:
        s = await get_or_init_settings()
        return Settings(**s)
    await get_or_init_settings()
    await db.settings.update_one({"_id": "global"}, {"$set": update_data})
    doc = await db.settings.find_one({"_id": "global"}, {"_id": 0})
    return Settings(**doc)


# Motor state
@api_router.get("/motor/state", response_model=MotorState)
async def get_state():
    s = await get_or_init_state()
    return MotorState(**s)


@api_router.put("/motor/state", response_model=MotorState)
async def update_state(payload: MotorStateUpdate):
    update_data = {k: v for k, v in payload.model_dump().items() if v is not None}
    update_data["last_updated"] = utc_now_iso()
    await get_or_init_state()
    await db.motor_state.update_one({"_id": "global"}, {"$set": update_data})
    doc = await db.motor_state.find_one({"_id": "global"}, {"_id": 0})
    return MotorState(**doc)


@api_router.post("/motor/action")
async def motor_action(payload: MotorAction):
    """Record a motor command (sent via SMS by the device). Updates state + logs."""
    await get_or_init_state()
    state_update = {"last_updated": utc_now_iso()}
    log_event = ""
    log_msg = ""

    if payload.action == "start":
        state_update["running"] = True
        state_update["current_amps"] = 5.2  # simulated baseline
        log_event = "motor_on"
        log_msg = "Motor START command dispatched via SMS"
    elif payload.action == "stop":
        state_update["running"] = False
        state_update["current_amps"] = 0.0
        log_event = "motor_off"
        log_msg = "Motor STOP command dispatched via SMS"
    elif payload.action == "auto_on":
        log_event = "auto_switch"
        log_msg = "Auto-switch ENABLED via SMS"
        await db.settings.update_one({"_id": "global"}, {"$set": {"auto_switch_enabled": True}}, upsert=True)
    elif payload.action == "auto_off":
        log_event = "auto_switch"
        log_msg = "Auto-switch DISABLED via SMS"
        await db.settings.update_one({"_id": "global"}, {"$set": {"auto_switch_enabled": False}}, upsert=True)
    else:
        raise HTTPException(status_code=400, detail="Invalid action")

    if payload.action in ("start", "stop"):
        await db.motor_state.update_one({"_id": "global"}, {"$set": state_update})

    log = await add_log(log_event, payload.source, log_msg, state_update.get("current_amps"))
    state = await get_or_init_state()
    return {"state": MotorState(**state), "log": log}


# Logs
@api_router.get("/logs", response_model=List[LogEntry])
async def list_logs(limit: int = 200, source: Optional[str] = None):
    query = {}
    if source and source != "all":
        if source == "errors":
            query["event"] = "error"
        else:
            query["source"] = source
    cursor = db.logs.find(query, {"_id": 0}).sort("timestamp", -1).limit(limit)
    items = await cursor.to_list(length=limit)
    return [LogEntry(**i) for i in items]


@api_router.post("/logs", response_model=LogEntry)
async def create_log(payload: LogCreate):
    return await add_log(**payload.model_dump())


@api_router.delete("/logs")
async def clear_logs():
    res = await db.logs.delete_many({})
    return {"deleted": res.deleted_count}


# Timers
@api_router.get("/timers", response_model=List[Timer])
async def list_timers():
    cursor = db.timers.find({}, {"_id": 0}).sort("created_at", -1)
    items = await cursor.to_list(length=200)
    return [Timer(**i) for i in items]


@api_router.post("/timers", response_model=Timer)
async def create_timer(payload: TimerCreate):
    now = datetime.now(timezone.utc)
    from datetime import timedelta
    fire_at = (now + timedelta(seconds=payload.delay_seconds)).isoformat()
    t = Timer(
        label=payload.label,
        action=payload.action,
        delay_seconds=payload.delay_seconds,
        fire_at=fire_at,
    )
    await db.timers.insert_one(t.model_dump())
    await add_log("timer_created", "manual", f"Timer '{t.label}' created ({payload.action}) in {payload.delay_seconds}s")
    return t


@api_router.put("/timers/{timer_id}", response_model=Timer)
async def update_timer(timer_id: str, payload: TimerUpdate):
    update_data = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not update_data:
        doc = await db.timers.find_one({"id": timer_id}, {"_id": 0})
        if not doc:
            raise HTTPException(404, "Timer not found")
        return Timer(**doc)
    await db.timers.update_one({"id": timer_id}, {"$set": update_data})
    doc = await db.timers.find_one({"id": timer_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Timer not found")
    return Timer(**doc)


@api_router.delete("/timers/{timer_id}")
async def delete_timer(timer_id: str):
    res = await db.timers.delete_one({"id": timer_id})
    return {"deleted": res.deleted_count}


@api_router.post("/timers/{timer_id}/fire")
async def fire_timer(timer_id: str):
    """Called by the app when a timer reaches zero - records the action."""
    doc = await db.timers.find_one({"id": timer_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Timer not found")
    t = Timer(**doc)
    await db.timers.update_one({"id": timer_id}, {"$set": {"fired": True, "enabled": False}})
    action = "start" if t.action == "start" else "stop"
    await motor_action(MotorAction(action=action, source="timer"))
    await add_log("timer_triggered", "timer", f"Timer '{t.label}' fired → motor {t.action.upper()}")
    return {"ok": True}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
