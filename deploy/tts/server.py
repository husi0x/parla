import asyncio
import hashlib
import os
import pathlib
import tempfile
import time
from aiohttp import web
import edge_tts

CACHE_DIR = pathlib.Path(os.environ.get("TTS_CACHE_DIR", "/cache"))
MAX_CACHE_BYTES = int(os.environ.get("TTS_MAX_CACHE_BYTES", str(256 * 1024 * 1024)))
MAX_TEXT_LEN = 3000

VOICES = {
    "EN": os.environ.get("TTS_VOICE_EN", "en-US-AndrewNeural"),
    "ES": os.environ.get("TTS_VOICE_ES", "es-ES-AlvaroNeural"),
}

inflight: dict[str, asyncio.Future[bytes]] = {}


def cache_key(language: str, text: str) -> tuple[str, str]:
    voice = VOICES.get(language, VOICES["EN"])
    normalized = " ".join(text.strip().split())
    digest = hashlib.sha256(f"{voice}\0{normalized}".encode("utf-8")).hexdigest()
    return voice, digest


def prune_cache_if_needed() -> None:
    if not CACHE_DIR.exists():
        return
    files = []
    total = 0
    for p in CACHE_DIR.glob("*.mp3"):
        try:
            st = p.stat()
            files.append((st.st_atime, st.st_size, p))
            total += st.st_size
        except FileNotFoundError:
            continue

    if total <= MAX_CACHE_BYTES:
        return

    files.sort(key=lambda item: item[0])
    target = int(MAX_CACHE_BYTES * 0.85)
    for _, size, p in files:
        if total <= target:
            break
        try:
            p.unlink(missing_ok=True)
            total -= size
        except OSError:
            pass


async def synthesize_mp3(voice: str, text: str) -> bytes:
    last_err: Exception | None = None
    for attempt in range(2):
        try:
            comm = edge_tts.Communicate(text, voice)
            buf = bytearray()
            async for chunk in comm.stream():
                if chunk["type"] == "audio":
                    buf.extend(chunk["data"])
            if len(buf) > 128:
                return bytes(buf)
            raise RuntimeError("Empty audio buffer from Edge TTS")
        except Exception as err:
            last_err = err
            if attempt == 0:
                await asyncio.sleep(0.35)
    raise last_err or RuntimeError("TTS synthesis failed")


async def handle_health(_request: web.Request) -> web.Response:
    return web.json_response({"status": "ok", "engine": "edge-neural", "voices": VOICES})


async def handle_speak(request: web.Request) -> web.Response:
    try:
        payload = await request.json()
    except Exception:
        return web.Response(status=400, text="Invalid JSON")

    text = str(payload.get("text", "")).strip()
    language = str(payload.get("language", "EN")).upper()
    if not text or len(text) > MAX_TEXT_LEN or language not in VOICES:
        return web.Response(status=400, text="Invalid text or language")

    voice, digest = cache_key(language, text)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cached_path = CACHE_DIR / f"{digest}.mp3"

    if cached_path.exists():
        try:
            now = time.time()
            os.utime(cached_path, (now, now))
            data = cached_path.read_bytes()
            if len(data) > 128:
                return web.Response(
                    body=data,
                    content_type="audio/mpeg",
                    headers={"X-Voice-Cache": "HIT", "X-Voice-Name": voice},
                )
        except OSError:
            pass

    existing = inflight.get(digest)
    if existing is not None:
        try:
            data = await existing
            return web.Response(
                body=data,
                content_type="audio/mpeg",
                headers={"X-Voice-Cache": "COALESCED", "X-Voice-Name": voice},
            )
        except Exception:
            return web.Response(status=502, text="TTS synthesis failed")

    loop = asyncio.get_running_loop()
    fut: asyncio.Future[bytes] = loop.create_future()
    inflight[digest] = fut

    try:
        data = await synthesize_mp3(voice, text)
        fd, tmp_name = tempfile.mkstemp(dir=CACHE_DIR, suffix=".tmp")
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(data)
            os.replace(tmp_name, cached_path)
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
        prune_cache_if_needed()
        if not fut.done():
            fut.set_result(data)
        return web.Response(
            body=data,
            content_type="audio/mpeg",
            headers={"X-Voice-Cache": "MISS", "X-Voice-Name": voice},
        )
    except Exception as err:
        if not fut.done():
            fut.set_exception(err)
        return web.Response(status=502, text="TTS synthesis failed")
    finally:
        inflight.pop(digest, None)


def create_app() -> web.Application:
    app = web.Application(client_max_size=64 * 1024)
    app.router.add_get("/health", handle_health)
    app.router.add_post("/speak", handle_speak)
    return app


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    web.run_app(create_app(), host="0.0.0.0", port=port)
