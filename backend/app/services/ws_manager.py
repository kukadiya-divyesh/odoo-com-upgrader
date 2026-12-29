import asyncio
from collections import defaultdict
from typing import Any

from fastapi import WebSocket


class WebSocketManager:
    """Broadcasts granular migration events to connected browser clients."""

    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, migration_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._connections[migration_id].add(websocket)

    async def disconnect(self, migration_id: str, websocket: WebSocket) -> None:
        async with self._lock:
            conns = self._connections.get(migration_id)
            if conns and websocket in conns:
                conns.remove(websocket)
            if conns is not None and len(conns) == 0:
                self._connections.pop(migration_id, None)

    async def broadcast(self, migration_id: str, payload: dict[str, Any]) -> None:
        async with self._lock:
            targets = list(self._connections.get(migration_id, ()))
        dead: list[WebSocket] = []
        for ws in targets:
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        if dead:
            async with self._lock:
                conns = self._connections.get(migration_id)
                if conns:
                    for ws in dead:
                        conns.discard(ws)


ws_manager = WebSocketManager()
