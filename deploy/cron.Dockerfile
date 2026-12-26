FROM node:22-bookworm-slim
COPY deploy/cron.mjs /opt/comentaai/cron.mjs
CMD ["node", "/opt/comentaai/cron.mjs"]
