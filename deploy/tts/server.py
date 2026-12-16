import asyncio
import hashlib
import os
import pathlib
import socket
import tempfile
import time
import aiohttp
from aiohttp import web
import edge_tts

CACHE_DIR = pathlib.Path(os.environ.get("TTS_CACHE_DIR", "/cache"))
MAX_CACHE_BYTES = int(os.environ.get("TTS_MAX_CACHE_BYTES", str(256 * 1024 * 1024)))
MAX_TEXT_LEN = 3000

DEFAULT_VOICES = {
    "EN": os.environ.get("TTS_VOICE_EN", "en-US-AndrewNeural"),
    "ES": os.environ.get("TTS_VOICE_ES", "es-ES-AlvaroNeural"),
}

ALLOWED_VOICES = {
    "EN": {
        "en-US-AndrewNeural",
        "en-GB-RyanNeural",
        "en-US-AvaNeural",
        "en-GB-SoniaNeural",
    },
    "ES": {
        "es-ES-AlvaroNeural",
        "es-MX-JorgeNeural",
        "es-ES-ElviraNeural",
    },
}

ELEVENLABS_API_KEY = os.environ.get("ELEVENLABS_API_KEY", "").strip()
ELEVENLABS_VOICE_IDS = {
    "en-US-AndrewNeural": os.environ.get("ELEVENLABS_VOICE_EN_US", "pNInz6obpgDQGcFmaJgB"),
    "en-GB-RyanNeural": os.environ.get("ELEVENLABS_VOICE_EN_GB", "JBFqnCBsd6RMkjVDRZzb"),
    "en-US-AvaNeural": os.environ.get("ELEVENLABS_VOICE_EN_F", "21m00Tcm4TlvDq8ikWAM"),
    "en-GB-SoniaNeural": os.environ.get("ELEVENLABS_VOICE_EN_GB_F", "XB0fDUnXU5powFXDhCwa"),
    "es-ES-AlvaroNeural": os.environ.get("ELEVENLABS_VOICE_ES_ES", "pNInz6obpgDQGcFmaJgB"),
    "es-MX-JorgeNeural": os.environ.get("ELEVENLABS_VOICE_ES_MX", "JBFqnCBsd6RMkjVDRZzb"),
    "es-ES-ElviraNeural": os.environ.get("ELEVENLABS_VOICE_ES_F", "21m00Tcm4TlvDq8ikWAM"),
}
ELEVENLABS_MODEL = os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2")

inflight: dict[str, asyncio.Future[bytes]] = {}
prefetch_sem = asyncio.Semaphore(2)


def resolve_voice(language: str, requested_voice: str | None) -> str:
    allowed = ALLOWED_VOICES.get(language, ALLOWED_VOICES["EN"])
    if requested_voice and requested_voice in allowed:
        return requested_voice
    return DEFAULT_VOICES.get(language, DEFAULT_VOICES["EN"])


def cache_key(language: str, text: str, requested_voice: str | None = None) -> tuple[str, str]:
    voice = resolve_voice(language, requested_voice)
    engine_tag = "el" if ELEVENLABS_API_KEY else "edge"
    normalized = " ".join(text.strip().split())
    digest = hashlib.sha256(f"{engine_tag}\0{voice}\0{normalized}".encode("utf-8")).hexdigest()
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


async def synthesize_elevenlabs(voice: str, text: str) -> bytes | None:
    if not ELEVENLABS_API_KEY:
        return None
    voice_id = ELEVENLABS_VOICE_IDS.get(voice, "pNInz6obpgDQGcFmaJgB")
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
    headers = {
        "xi-api-key": ELEVENLABS_API_KEY,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
    }
    payload = {
        "text": text,
        "model_id": ELEVENLABS_MODEL,
        "voice_settings": {"stability": 0.45, "similarity_boost": 0.75},
    }
    connector = aiohttp.TCPConnector(family=socket.AF_INET)
    timeout = aiohttp.ClientTimeout(total=15)
    try:
        async with aiohttp.ClientSession(connector=connector, timeout=timeout) as session:
            async with session.post(url, json=payload, headers=headers) as resp:
                if resp.status == 200:
                    data = await resp.read()
                    if len(data) > 128:
                        return data
    except Exception:
        return None
    return None


async def synthesize_edge(voice: str, text: str) -> bytes:
    last_err: Exception | None = None
    for attempt in range(2):
        connector = aiohttp.TCPConnector(family=socket.AF_INET)
        try:
            comm = edge_tts.Communicate(
                text,
                voice,
                connector=connector,
                connect_timeout=8,
                receive_timeout=25,
            )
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
                await asyncio.sleep(0.3)
        finally:
            if not connector.closed:
                await connector.close()
    raise last_err or RuntimeError("TTS synthesis failed")


async def synthesize_mp3(voice: str, text: str) -> bytes:
    if ELEVENLABS_API_KEY:
        el_data = await synthesize_elevenlabs(voice, text)
        if el_data:
            return el_data
    return await synthesize_edge(voice, text)


async def get_or_synthesize(
    language: str, text: str, requested_voice: str | None = None
) -> tuple[bytes, str, str]:
    voice, digest = cache_key(language, text, requested_voice)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cached_path = CACHE_DIR / f"{digest}.mp3"

    if cached_path.exists():
        try:
            now = time.time()
            os.utime(cached_path, (now, now))
            data = cached_path.read_bytes()
            if len(data) > 128:
                return data, "HIT", voice
        except OSError:
            pass

    existing = inflight.get(digest)
    if existing is not None:
        data = await existing
        return data, "COALESCED", voice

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
        return data, "MISS", voice
    except Exception as err:
        if not fut.done():
            fut.set_exception(err)
        raise
    finally:
        inflight.pop(digest, None)


async def prefetch_one(language: str, text: str, requested_voice: str | None = None) -> None:
    _, digest = cache_key(language, text, requested_voice)
    if (CACHE_DIR / f"{digest}.mp3").exists() or digest in inflight:
        return
    async with prefetch_sem:
        try:
            await get_or_synthesize(language, text, requested_voice)
        except Exception:
            pass


async def handle_health(_request: web.Request) -> web.Response:
    return web.json_response(
        {
            "status": "ok",
            "engine": "elevenlabs+edge-fallback" if ELEVENLABS_API_KEY else "edge-neural-ipv4",
            "voices": DEFAULT_VOICES,
            "allowedVoices": {k: sorted(v) for k, v in ALLOWED_VOICES.items()},
        }
    )


async def handle_speak(request: web.Request) -> web.Response:
    try:
        payload = await request.json()
    except Exception:
        return web.Response(status=400, text="Invalid JSON")

    text = str(payload.get("text", "")).strip()
    language = str(payload.get("language", "EN")).upper()
    requested_voice = payload.get("voice")
    if requested_voice is not None:
        requested_voice = str(requested_voice).strip() or None

    if not text or len(text) > MAX_TEXT_LEN or language not in DEFAULT_VOICES:
        return web.Response(status=400, text="Invalid text or language")

    try:
        data, cache_state, voice = await get_or_synthesize(language, text, requested_voice)
        return web.Response(
            body=data,
            content_type="audio/mpeg",
            headers={"X-Voice-Cache": cache_state, "X-Voice-Name": voice},
        )
    except Exception:
        return web.Response(status=502, text="TTS synthesis failed")


async def handle_prefetch(request: web.Request) -> web.Response:
    try:
        payload = await request.json()
    except Exception:
        return web.Response(status=400, text="Invalid JSON")

    language = str(payload.get("language", "EN")).upper()
    requested_voice = payload.get("voice")
    if requested_voice is not None:
        requested_voice = str(requested_voice).strip() or None
    texts = payload.get("texts")
    if language not in DEFAULT_VOICES or not isinstance(texts, list):
        return web.Response(status=400, text="Invalid prefetch payload")

    queued = 0
    for raw in texts[:16]:
        text = str(raw or "").strip()
        if not text or len(text) > MAX_TEXT_LEN:
            continue
        asyncio.create_task(prefetch_one(language, text, requested_voice))
        queued += 1

    return web.json_response({"queued": queued}, status=202)


def create_app() -> web.Application:
    app = web.Application(client_max_size=128 * 1024)
    app.router.add_get("/health", handle_health)
    app.router.add_post("/speak", handle_speak)
    app.router.add_post("/prefetch", handle_prefetch)
    return app


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    web.run_app(create_app(), host="0.0.0.0", port=port)
