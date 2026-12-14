"""Optional score-race relay. Install websockets 16 and proxy /duel over TLS."""
import asyncio
import re
from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed

waiting = {}
partners = {}

async def handle(socket):
    room = socket.request.path
    if not re.fullmatch(r'/duel/fuellab83-(quick|private-[a-z0-9]{4,24})', room):
        await socket.close(1008)
        return
    other = waiting.pop(room, None)
    try:
        async with asyncio.timeout(240):
            if other is None:
                waiting[room] = socket
            else:
                partners[other] = socket
                partners[socket] = other
                await other.send('host')
                await socket.send('guest')
            async for data in socket:
                if not isinstance(data, str) or socket not in partners:
                    break
                await partners[socket].send(data)
    except (TimeoutError, ConnectionClosed):
        pass
    finally:
        if waiting.get(room) is socket:
            del waiting[room]
        other = partners.pop(socket, None)
        if other is not None:
            partners.pop(other, None)
            await other.close()

async def main():
    async with serve(handle, '127.0.0.1', 9012, max_size=256, max_queue=8, compression=None):
        await asyncio.Future()

if __name__ == '__main__':
    asyncio.run(main())
