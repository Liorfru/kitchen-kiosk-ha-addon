FROM node:20-alpine

WORKDIR /app

# Only install tiny runtime dependencies (express, cors, qrcode); frontend dist/ is prebuilt
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY dist ./dist
COPY server ./server
COPY run.sh /run.sh
RUN chmod a+x /run.sh

EXPOSE 3080

CMD [ "/run.sh" ]
