FROM nvidia/cuda:12.1.1-runtime-ubuntu22.04

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    VTON_WEIGHTS_DIR=/app/weights \
    VTON_OUTPUT_FORMAT=WEBP \
    VTON_MAX_IMAGE_MB=5

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip python3-venv git libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Clone official FASHN VTON v1.5 repo (Apache-2.0) and install package
RUN git clone --depth 1 https://github.com/fashn-AI/fashn-vton-1.5.git /opt/fashn-vton-1.5 \
    && python3 -m pip install --upgrade pip \
    && python3 -m pip install -e /opt/fashn-vton-1.5

COPY requirements.txt ./
RUN python3 -m pip install -r requirements.txt

COPY app.py ./

# Download weights at runtime or mount /app/weights volume:
#   python3 /opt/fashn-vton-1.5/scripts/download_weights.py --weights-dir /app/weights
VOLUME ["/app/weights"]

EXPOSE 8010

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8010", "--workers", "1"]
