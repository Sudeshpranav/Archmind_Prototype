# Full-stack Cloud Run container: React/Vite + Express + Python inference worker.
FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip     && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY requirements.txt ./
RUN python3 -m pip install --break-system-packages --no-cache-dir -r requirements.txt

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PYTHON_BIN=python3
ENV PORT=8080
EXPOSE 8080

CMD ["npm", "start"]
