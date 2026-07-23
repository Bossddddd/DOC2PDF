# ใช้ Node.js เวอร์ชันล่าสุดเป็นฐาน
FROM node:20-bullseye-slim

# อัปเดตระบบและติดตั้ง LibreOffice Writer เท่านั้น (ไม่ติดตั้ง Calc, Impress, Draw)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-writer \
    libreoffice-l10n-th \
    libthai0 \
    libthai-data \
    hunspell-th \
    fontconfig \
    ca-certificates \
    && apt-get purge -y libreoffice-calc libreoffice-impress libreoffice-draw 2>/dev/null || true \
    && apt-get autoremove -y \
    && rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/* \
    && rm -rf /usr/share/doc /usr/share/man

# กำหนดโฟลเดอร์ทำงานภายใน Docker
WORKDIR /app

# ติดตั้งฟอนต์ TH SarabunPSK ของแท้จากเครื่อง
COPY fonts/THSarabunPSK*.ttf /usr/share/fonts/truetype/th-sarabun-psk/
RUN fc-cache -fv

# สร้าง LibreOffice user profile ที่เปิด CTL + ตั้ง default Thai font
RUN mkdir -p /tmp/libreoffice-profile/user && \
    cat > /tmp/libreoffice-profile/user/registrymodifications.xcu << 'XMLEOF'
<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <item oor:path="/org.openoffice.Office.Linguistic/General"><prop oor:name="DefaultLocale" oor:op="fuse"><value>th</value></prop></item>
  <item oor:path="/org.openoffice.Office.Common/I18N/CTL"><prop oor:name="CTLFont" oor:op="fuse"><value>true</value></prop></item>
  <item oor:path="/org.openoffice.Office.Common/I18N/CTL"><prop oor:name="CTLSequenceChecking" oor:op="fuse"><value>true</value></prop></item>
  <item oor:path="/org.openoffice.VCL"><prop oor:name="DefaultFontCTL" oor:op="fuse"><value>TH SarabunPSK</value></prop></item>
</oor:items>
XMLEOF

# สร้าง fontconfig substitution rule
RUN mkdir -p /etc/fonts/conf.d && \
    cat > /etc/fonts/conf.d/99-thai-font.conf << 'FONTEOF'
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <alias>
    <family>TH Sarabun New</family>
    <prefer><family>TH SarabunPSK</family></prefer>
  </alias>
  <alias>
    <family>TH SarabunIT๙</family>
    <prefer><family>TH SarabunPSK</family></prefer>
  </alias>
  <alias>
    <family>Angsana New</family>
    <prefer><family>TH SarabunPSK</family></prefer>
  </alias>
</fontconfig>
FONTEOF
RUN fc-cache -fv

# คัดลอกไฟล์ package.json มาติดตั้ง dependencies ก่อน
COPY package*.json ./
RUN npm install --production

# คัดลอกโค้ดทั้งหมดในโฟลเดอร์เราไปใส่ใน Docker
COPY . .

# สร้าง temp directory สำหรับ conversion (ใช้ /dev/shm สำหรับ RAM-backed I/O)
RUN mkdir -p /dev/shm/doc2pdf-temp

# ตั้ง TEMP_DIR ให้ใช้ RAM disk แทน disk ปกติ
ENV PORT=3001
ENV TEMP_DIR=/dev/shm/doc2pdf-temp
EXPOSE 3001

# คำสั่งสำหรับเริ่มการทำงานของเซิร์ฟเวอร์
CMD ["node", "server.js"]
