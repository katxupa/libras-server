# syntax=docker/dockerfile:1

# Builds the app. Blood and clang stay in this stage.
FROM ubuntu:24.04 AS build
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates clang curl git lld \
    && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL https://raw.githubusercontent.com/anomalyco/blood/v0.0.26/tools/install/install.sh -o /tmp/install.sh \
    && sh /tmp/install.sh --version 0.0.26 \
    && rm /tmp/install.sh
WORKDIR /src
COPY . .
RUN sh scripts/build.sh

# What people run: one program and its files.
FROM debian:12-slim
WORKDIR /app
COPY --from=build /src/libras ./
COPY --from=build /src/public ./public
# Inside a container, 127.0.0.1 is only the container itself.
ENV HOST=0.0.0.0 PORT=4000
USER 65534:65534
EXPOSE 4000
ENTRYPOINT ["./libras"]
