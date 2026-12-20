"""Real-time couple channel over WebSockets.

Clients connect to ``/api/ws?token=<jwt>``. Each socket joins its couple's room.
Server pushes events: ``chat`` (new message), ``task`` (partner task progress),
``typing``, ``presence``, ``couple`` (met-on date changed), ``kit_unlocked``.
Clients may send ``ping`` (→ ``pong``) and ``typing``.
"""
from __future__ import annotations
from typing import Dict, Optional, Set, Tuple

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from server import db, decode_token, logger

router = APIRouter(prefix="/api")

# couple_id -> set of (websocket, user_id)
_rooms: Dict[str, Set[Tuple[WebSocket, str]]] = {}


def _online_ids(couple_id: str) -> list:
    return sorted({uid for _, uid in _rooms.get(couple_id, set())})


async def broadcast(couple_id: Optional[str], event: dict, exclude_user: Optional[str] = None) -> None:
    if not couple_id:
        return
    room = _rooms.get(couple_id)
    if not room:
        return
    dead = []
    for ws, uid in list(room):
        if exclude_user and uid == exclude_user:
            continue
        try:
            await ws.send_json(event)
        except Exception:
            dead.append((ws, uid))
    for d in dead:
        room.discard(d)


@router.websocket("/ws")
async def couple_socket(websocket: WebSocket, token: str = ""):
    try:
        payload = decode_token(token)
    except Exception:
        await websocket.accept()
        await websocket.close(code=4401)
        return
    user = await db.users.find_one({"id": payload.get("sub")}, {"_id": 0, "id": 1, "couple_id": 1})
    if not user or not user.get("couple_id"):
        await websocket.accept()
        await websocket.close(code=4403)
        return
    await websocket.accept()
    cid, uid = user["couple_id"], user["id"]
    entry = (websocket, uid)
    _rooms.setdefault(cid, set()).add(entry)
    await websocket.send_json({"type": "hello", "online": _online_ids(cid)})
    await broadcast(cid, {"type": "presence", "online": _online_ids(cid)}, exclude_user=uid)
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text("pong")
            elif msg == "typing":
                await broadcast(cid, {"type": "typing", "user_id": uid}, exclude_user=uid)
    except WebSocketDisconnect:
        pass
    except Exception as e:  # network drop
        logger.info(f"ws closed: {e}")
    finally:
        _rooms.get(cid, set()).discard(entry)
        await broadcast(cid, {"type": "presence", "online": _online_ids(cid)})
