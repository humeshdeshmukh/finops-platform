# ==============================================================================
# Stage 1: Builder — Install Python dependencies and kubectl CLI
# ==============================================================================
FROM python:3.11-slim AS builder

# Install build tools and curl
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install kubectl CLI for cluster downscaling simulation
RUN curl -LO "https://dl.k8s.io/release/v1.30.0/bin/linux/amd64/kubectl" \
    && chmod +x kubectl \
    && mv kubectl /usr/local/bin/

# Create virtual environment and install Python deps
WORKDIR /build
COPY app/requirements.txt .
RUN python -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir --upgrade pip \
    && /opt/venv/bin/pip install --no-cache-dir -r requirements.txt

# ==============================================================================
# Stage 2: Runner — Minimal runtime image
# ==============================================================================
FROM python:3.11-slim AS runner

# Copy kubectl binary from builder
COPY --from=builder /usr/local/bin/kubectl /usr/local/bin/kubectl

# Copy Python virtual environment from builder
COPY --from=builder /opt/venv /opt/venv

# Set PATH to use the virtual environment
ENV PATH="/opt/venv/bin:$PATH"
ENV PYTHONUNBUFFERED=1
ENV PORT=5005

# Create non-root user for security compliance
RUN groupadd -r appuser && useradd -r -g appuser -d /app -s /sbin/nologin appuser

WORKDIR /app

# Copy application code and assets
COPY app/ .

# Adjust permissions for security
RUN chown -R appuser:appuser /app

# Switch to non-root user
USER appuser

# Expose application port
EXPOSE ${PORT}

# Health check probe
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:${PORT}/health')" || exit 1

# Start with gunicorn
CMD ["gunicorn", "--bind", "0.0.0.0:5005", "--workers", "1", "--threads", "2", "--timeout", "60", "main:app"]
