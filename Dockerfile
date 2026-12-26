FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN ONNXRUNTIME_NODE_INSTALL=skip npm ci --no-audit --no-fund
COPY . .
RUN npm run model && npm run build && chown -R node:node /app/.next
USER node
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm","start","--","-H","0.0.0.0"]
