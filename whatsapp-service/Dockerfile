FROM node:20-alpine

RUN apk add --no-cache git

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

ENV PORT=3001
ENV SESSIONS_DIR=/app/sessions

VOLUME ["/app/sessions"]

EXPOSE 3001

CMD ["npm", "start"]
