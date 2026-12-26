# AgentEval Studio — static web app, zero dependencies.
# Build: docker build -t agenteval-studio .   Run: docker run -p 8000:8000 agenteval-studio
FROM python:3.12-alpine
WORKDIR /app
COPY index.html manifest.json robots.txt sitemap.xml ./
COPY assets ./assets
COPY docs ./docs
RUN adduser -D agenteval && chown -R agenteval /app
USER agenteval
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8000/ >/dev/null || exit 1
CMD ["python3", "-m", "http.server", "8000", "--bind", "0.0.0.0"]
