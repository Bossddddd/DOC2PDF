# ใช้ Node.js เวอร์ชันล่าสุดเป็นฐาน
FROM node:20-bullseye-slim

# อัปเดตระบบและติดตั้ง LibreOffice พร้อมแพ็กเกจภาษาไทย และฟอนต์ภาษาไทยพื้นฐานกันเหนียว
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice \
    libreoffice-writer \
    libreoffice-l10n-th \
    fonts-thai-tlwg \
    git \
    fontconfig \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# ดาวน์โหลดและติดตั้งฟอนต์ TH Sarabun New แบบอัตโนมัติ
RUN git -c http.sslVerify=false clone --depth 1 https://github.com/Phonbopit/sarabun-webfont.git && \
    mkdir -p /usr/share/fonts/truetype/sarabun && \
    cp sarabun-webfont/fonts/*.ttf /usr/share/fonts/truetype/sarabun/ && \
    rm -rf sarabun-webfont && \
    fc-cache -fv

# กำหนดโฟลเดอร์ทำงานภายใน Docker
WORKDIR /app

# คัดลอกไฟล์ package.json มาติดตั้ง dependencies ก่อน
COPY package*.json ./
RUN npm install --production

# คัดลอกโค้ดทั้งหมดในโฟลเดอร์เราไปใส่ใน Docker
COPY . .

# กำหนด Port
ENV PORT=3001
EXPOSE 3001

# คำสั่งสำหรับเริ่มการทำงานของเซิร์ฟเวอร์
CMD ["node", "server.js"]
