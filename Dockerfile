# ใช้ Node.js เวอร์ชันล่าสุดเป็นฐาน
FROM node:20-bullseye-slim

# อัปเดตระบบและติดตั้ง LibreOffice พร้อมแพ็กเกจภาษาไทย (ลบฟอนต์อื่นออกหมด)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice \
    libreoffice-writer \
    libreoffice-l10n-th \
    fontconfig \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# กำหนดโฟลเดอร์ทำงานภายใน Docker
WORKDIR /app

# คัดลอกไฟล์ตั้งค่า Fontconfig และฟอนต์ TH Sarabun ของแท้จากเครื่อง
COPY local.conf /etc/fonts/conf.d/99-local.conf
COPY fonts/ /usr/share/fonts/truetype/sarabun-offline/
RUN fc-cache -fv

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
