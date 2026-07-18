# ใช้ Node.js เวอร์ชันล่าสุดเป็นฐาน
FROM node:20-bullseye-slim

# อัปเดตระบบและติดตั้ง LibreOffice พร้อมแพ็กเกจภาษาไทย
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice \
    libreoffice-writer \
    libreoffice-l10n-th \
    fontconfig \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# กำหนดโฟลเดอร์ทำงานภายใน Docker
WORKDIR /app

# ติดตั้งฟอนต์ TH SarabunPSK ของแท้จากเครื่อง
COPY fonts/THSarabunPSK*.ttf /usr/share/fonts/truetype/th-sarabun-psk/
RUN fc-cache -fv

# สร้าง LibreOffice user profile ที่เปิด CTL (Thai) ไว้แล้ว
RUN mkdir -p /tmp/libreoffice-profile/user/registrymodifications.xcu_dir && \
    echo '<?xml version="1.0" encoding="UTF-8"?>' > /tmp/libreoffice-profile/user/registrymodifications.xcu && \
    echo '<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' >> /tmp/libreoffice-profile/user/registrymodifications.xcu && \
    echo '<item oor:path="/org.openoffice.Office.Linguistic/General"><prop oor:name="DefaultLocale" oor:op="fuse"><value>th</value></prop></item>' >> /tmp/libreoffice-profile/user/registrymodifications.xcu && \
    echo '<item oor:path="/org.openoffice.Office.Common/I18N/CTL"><prop oor:name="CTLFont" oor:op="fuse"><value>true</value></prop></item>' >> /tmp/libreoffice-profile/user/registrymodifications.xcu && \
    echo '<item oor:path="/org.openoffice.Office.Common/I18N/CTL"><prop oor:name="CTLSequenceChecking" oor:op="fuse"><value>true</value></prop></item>' >> /tmp/libreoffice-profile/user/registrymodifications.xcu && \
    echo '</oor:items>' >> /tmp/libreoffice-profile/user/registrymodifications.xcu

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
