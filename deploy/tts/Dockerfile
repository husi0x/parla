FROM python:3.12-alpine

WORKDIR /app
RUN pip install --no-cache-dir edge-tts==7.4.2

COPY server.py /app/server.py
RUN mkdir -p /cache

ENV PORT=8000
ENV TTS_CACHE_DIR=/cache
ENV TTS_MAX_CACHE_BYTES=268435456

EXPOSE 8000
CMD ["python3", "/app/server.py"]
