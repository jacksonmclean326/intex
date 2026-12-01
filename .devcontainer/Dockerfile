# fhss-synced-file

# .devcontainer/Dockerfile
FROM mcr.microsoft.com/vscode/devcontainers/typescript-node

# Install socat and AWS CLI dependencies
RUN apt-get update \
  && apt-get install -y socat curl unzip ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Install AWS CLI v2
RUN curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "/tmp/awscliv2.zip" \
  && unzip /tmp/awscliv2.zip -d /tmp \
  && /tmp/aws/install \
  && rm -rf /tmp/aws /tmp/awscliv2.zip

# Switch to the node user
USER node

# Install Playwright
RUN npx -y playwright install --with-deps chromium

# Install Angular CLI
# Enable CLI Autocomplete
RUN npm install -g @angular/cli
ARG USERNAME=node
RUN SOURCE="source <(ng completion script)" \
  && echo "$SOURCE" >> "/home/$USERNAME/.bashrc"
  
# Install Bitwarden
RUN npm install -g @bitwarden/cli
RUN bw config server https://vault.tooling.fhssweb.com

# Install Deno + FHSS CLI
ENV DENO_INSTALL=/home/node/.deno
ENV PATH=${DENO_INSTALL}/bin:${PATH}
ENV DENO_NO_UPDATE_CHECK=1
RUN curl -fsSL https://deno.land/install.sh | sh 
RUN deno install jsr:@fhss-web-team/fhss-cli -grAfn fhss --no-config
RUN echo "source <(fhss completions bash)" >> "/home/$USERNAME/.bashrc"
