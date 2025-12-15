FROM node:22.12.0-alpine3.21

LABEL "com.abc.image.authors"="team@abc.com"

ARG GIT_COMMIT_HASH
ARG GIT_TAG

ENV APP_COMMIT_HASH=$GIT_COMMIT_HASH
ENV APP_DIR=/app/srv/transaction-processor
ENV APP_VERSION=$GIT_TAG

RUN mkdir -p /root/.ssh \
  && mkdir -p $APP_DIR

COPY deployment/ssh /root/.ssh/

WORKDIR ${APP_DIR}

COPY *.json ./

RUN apk update \
  && apk add --no-cache git openssh \
  && chmod -R 600 /root/.ssh \
  && npm  ci --production --silent --fund=false --audit=false \
  && npm cache clean --force \
  && apk del git openssh \
  && rm -rf /root/.ssh

COPY . .

RUN chown -R node:node $APP_DIR

USER node