
# Audiobook Relay - Docker image (Render-friendly)
FROM node:20-bullseye

# Install Poppler (pdftotext, pdftoppm) and Tesseract with English + Urdu
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
      poppler-utils \
      tesseract-ocr tesseract-ocr-eng tesseract-ocr-urd && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json ./
RUN npm install --production
COPY server.js ./

EXPOSE 8080
CMD ["npm", "start"]
