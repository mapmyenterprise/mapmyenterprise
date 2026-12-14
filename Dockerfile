# /mapmyenterprise MCP server and CLI.
# docker run -i --rm -v "$PWD:/model" ghcr.io/mapmyenterprise/mapmyenterprise          # MCP server (stdio) on the mounted model
# docker run --rm -v "$PWD:/model" ghcr.io/mapmyenterprise/mapmyenterprise validate --model /model
FROM node:22-alpine
LABEL org.opencontainers.image.title="mapmyenterprise" \
      org.opencontainers.image.description="Guided, AI-first enterprise mapping: MCP server and CLI for mme-core models" \
      org.opencontainers.image.source="https://github.com/mapmyenterprise/mapmyenterprise" \
      org.opencontainers.image.url="https://mapmyenterprise.com" \
      org.opencontainers.image.licenses="Apache-2.0"
WORKDIR /app
COPY package.json ./
COPY dist ./dist
COPY schema ./schema
COPY catalogs ./catalogs
COPY skills ./skills
RUN mkdir -p /model && chown node:node /model
USER node
ENV NODE_ENV=production
VOLUME ["/model"]
ENTRYPOINT ["node", "/app/dist/mapmyenterprise.mjs"]
CMD ["mcp", "--model", "/model"]
