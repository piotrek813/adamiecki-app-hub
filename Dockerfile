# Stage 1: Frontend builder
FROM node:20-alpine AS frontend-builder
WORKDIR /app/frontend

COPY package.json ./
RUN npm install

COPY . .
RUN npm run build

# Stage 2: Backend builder
FROM python:3.10-slim as backend-builder

ENV LANG=en_US.UTF-8 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app/backend

COPY requirements.txt .

RUN python -m pip install --no-cache-dir -r ./requirements.txt

# Stage 3: Run (nginx serves the frontend on 80, uvicorn runs the API on 8000)
FROM python:3.10-slim as runner

RUN apt-get update \
    && apt-get install -y --no-install-recommends nginx \
    && rm -rf /var/lib/apt/lists/* /etc/nginx/sites-enabled/default

COPY --from=backend-builder /usr/local /usr/local
COPY *.py /app/backend/
COPY --from=frontend-builder /app/frontend/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

WORKDIR /app/backend

ENV LANG=en_US.UTF-8 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    BACKEND_PORT=8000 \
    SCHEDULING_DB_PATH=/app/backend/data/scheduling.db

RUN mkdir -p /app/backend/data

# 80 = frontend (AppHub entry point), 8000 = backend API
EXPOSE 80 8000

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${BACKEND_PORT} & exec nginx -g 'daemon off;'"]
