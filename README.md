# DOC2PDF — DOCX to PDF Conversion Microservice

> Microservice สำหรับแปลงไฟล์ Word (.doc/.docx) เป็น PDF ผ่าน LibreOffice บน Docker Container  
> รองรับภาษาไทยเต็มรูปแบบ พร้อมฟอนต์ TH SarabunPSK และ CTL (Complex Text Layout)

---

## 📋 สารบัญ

- [Tech Stack](#-tech-stack)
- [Features](#-features)
- [API Reference](#-api-reference)
- [Getting Started](#-getting-started)
- [Project Structure](#-project-structure)
- [CI/CD Pipeline](#-cicd-pipeline)
- [Docker Configuration](#-docker-configuration)
- [Thai Font & Language Support](#-thai-font--language-support)
- [Integration กับ HR-PDF](#-integration-กับ-hr-pdf)

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|------------|
| **Runtime** | Node.js 20 (Bullseye Slim) |
| **Framework** | Express 5 |
| **File Upload** | Multer 2 |
| **Document Converter** | LibreOffice (headless mode) |
| **Thai Font** | TH SarabunPSK (Regular, Bold, Italic, BoldItalic) |
| **Thai Support** | libthai, hunspell-th, CTL enabled |
| **Container** | Docker |
| **Deployment** | Render.com |

---

## ✨ Features

- **DOCX → PDF** — แปลงไฟล์ Word เป็น PDF ด้วย LibreOffice headless mode
- **รองรับภาษาไทย** — ติดตั้ง TH SarabunPSK + เปิด CTL (Complex Text Layout) ให้ตัดคำไทยถูกต้อง
- **Font Substitution** — Fallback mapping สำหรับฟอนต์ไทยที่ใช้บ่อย (TH Sarabun New, Angsana New)
- **Auto Cleanup** — ลบไฟล์ชั่วคราวอัตโนมัติหลังแปลงเสร็จ
- **File Size Limit** — จำกัดขนาดไฟล์อัปโหลดที่ 20MB
- **Timeout Protection** — กำหนด timeout 60 วินาทีสำหรับการแปลงแต่ละไฟล์

---

## 📡 API Reference

### `POST /api/convert-to-pdf`

แปลงไฟล์ DOCX เป็น PDF

**Request:**
| Field | Type | Description |
|-------|------|-------------|
| `document` | `file` (multipart/form-data) | ไฟล์ .doc หรือ .docx ที่ต้องการแปลง |

**Response:**
| สถานะ | Response |
|--------|----------|
| ✅ `200` | ไฟล์ PDF (binary) พร้อม Content-Disposition: attachment |
| ❌ `400` | `{ "success": false, "error": "..." }` — ไม่มีไฟล์ หรือไฟล์ผิดประเภท |
| ❌ `500` | `{ "success": false, "error": "..." }` — แปลงไม่สำเร็จ |

**ตัวอย่างการเรียกใช้:**

```bash
# cURL
curl -X POST \
  -F "document=@./my-document.docx" \
  https://doc2pdf-hqxs.onrender.com/api/convert-to-pdf \
  --output result.pdf

# JavaScript (fetch)
const formData = new FormData();
formData.append('document', file);

const res = await fetch('https://doc2pdf-hqxs.onrender.com/api/convert-to-pdf', {
  method: 'POST',
  body: formData,
});
const pdfBlob = await res.blob();
```

---

## 🚀 Getting Started

### Run with Docker (แนะนำ)

```bash
# Build Docker image
docker build -t doc2pdf .

# Run container
docker run -p 3001:3001 doc2pdf
```

เซิร์ฟเวอร์จะทำงานที่ [http://localhost:3001](http://localhost:3001)

### Run Locally (ต้องมี LibreOffice)

```bash
# ติดตั้ง dependencies
npm install

# รันเซิร์ฟเวอร์
node server.js
```

> ⚠️ การรันในเครื่องต้องมี LibreOffice ติดตั้งไว้ และต้องตั้ง path ให้ `soffice` เรียกใช้ได้

---

## 📁 Project Structure

```
DOC2PDF/
├── fonts/
│   ├── THSarabunPSK-Regular.ttf      # ฟอนต์ไทย (ปกติ)
│   ├── THSarabunPSK-Bold.ttf         # ฟอนต์ไทย (หนา)
│   ├── THSarabunPSK-Italic.ttf       # ฟอนต์ไทย (เอียง)
│   └── THSarabunPSK-BoldItalic.ttf   # ฟอนต์ไทย (หนา+เอียง)
├── temp/                              # ไฟล์ชั่วคราว (auto-cleanup)
├── server.js                          # 🎯 Express server + LibreOffice conversion
├── Dockerfile                         # Docker image config (Node.js + LibreOffice)
├── local.conf                         # Fontconfig substitution rules
├── .dockerignore                      # Docker build exclusions
├── package.json                       # Dependencies (express, multer)
└── README.md                          # เอกสารนี้
```

---

## 🔄 CI/CD Pipeline

โปรเจกต์นี้ Deploy บน **Render.com** โดยใช้ Docker — ทุกการ push ไปยัง `main` branch จะ trigger auto deploy อัตโนมัติ

### Pipeline Overview

```mermaid
graph TB
    subgraph DEV["🧑‍💻 Development"]
        D1["Developer Workstation"]
        D2["แก้ไข server.js / Dockerfile"]
        D3["ทดสอบในเครื่อง<br/><code>docker build + run</code>"]
        D1 --> D2 --> D3
    end

    subgraph VCS["📦 Version Control"]
        G1["GitHub Repository"]
        G2["Branch: main"]
        G1 --- G2
    end

    subgraph CI["⚙️ Render.com CI"]
        direction TB
        CI1["Trigger: Push to main"]
        CI2["Detect Dockerfile"]
        CI3["Build Docker Image"]
        CI4["Install LibreOffice<br/>+ Thai packages"]
        CI5["Copy TH SarabunPSK fonts"]
        CI6["Configure CTL profile"]
        CI7["Install Node.js dependencies"]
        CI1 --> CI2 --> CI3 --> CI4 --> CI5 --> CI6 --> CI7
    end

    subgraph CD["🚀 Render.com CD"]
        CD1["Deploy Docker Container"]
        CD2["doc2pdf-hqxs.onrender.com"]
        CD3["Health Check: Port 3001"]
        CD1 --> CD2 --> CD3
    end

    subgraph RUNTIME["⚡ Runtime"]
        RT1["รับ DOCX<br/>(multipart/form-data)"]
        RT2["บันทึกไฟล์ชั่วคราว<br/>(temp/)"]
        RT3["soffice --headless<br/>--convert-to pdf"]
        RT4["ส่ง PDF กลับ + cleanup"]
        RT1 --> RT2 --> RT3 --> RT4
    end

    DEV -->|"git push"| VCS
    VCS -->|"Webhook"| CI
    CI -->|"Build Success ✅"| CD
    CD --> RUNTIME

    style DEV fill:#1a1a2e,stroke:#16213e,color:#e0e0e0
    style VCS fill:#0d1b2a,stroke:#1b263b,color:#e0e0e0
    style CI fill:#3d2b1a,stroke:#5a3d2a,color:#e0e0e0
    style CD fill:#4a2d1a,stroke:#6a3d2a,color:#e0e0e0
    style RUNTIME fill:#132a13,stroke:#31572c,color:#e0e0e0
```

### Deployment Flow

```mermaid
sequenceDiagram
    actor Dev as 👩‍💻 Developer
    participant Git as GitHub
    participant Render as Render.com
    participant Docker as Docker Build
    participant Container as Container

    Dev->>Dev: แก้ไขโค้ด (server.js / Dockerfile)
    Dev->>Dev: ทดสอบในเครื่อง (docker build & run)
    Dev->>Git: git push origin main

    Git->>Render: Webhook: Push to main
    activate Render

    Render->>Docker: ตรวจพบ Dockerfile → เริ่ม Build

    rect rgb(61, 43, 26)
        Note over Docker: 🐳 Docker Build Process
        Docker->>Docker: FROM node:20-bullseye-slim
        Docker->>Docker: apt-get install libreoffice
        Docker->>Docker: apt-get install libthai, hunspell-th
        Docker->>Docker: COPY fonts/THSarabunPSK*.ttf → /usr/share/fonts/
        Docker->>Docker: fc-cache -fv (rebuild font cache)
        Docker->>Docker: สร้าง LibreOffice CTL profile
        Docker->>Docker: สร้าง fontconfig substitution rules
        Docker->>Docker: npm install --production
        Docker->>Docker: COPY . . (โค้ดทั้งหมด)
    end

    alt Build Failed ❌
        Docker-->>Render: Build Error
        Render-->>Dev: ❌ แจ้งเตือน
    else Build Success ✅
        Docker-->>Render: Image พร้อม
        Render->>Container: Deploy container (Port 3001)
        Container-->>Render: Health check ผ่าน ✅
        Render-->>Dev: 🟢 Deploy สำเร็จ
    end

    deactivate Render

    Note over Container: 🌐 พร้อมรับ request ที่<br/>doc2pdf-hqxs.onrender.com
```

### Build Steps

| Step | Layer | รายละเอียด |
|------|-------|------------|
| 1️⃣ | Base Image | `node:20-bullseye-slim` — Node.js runtime |
| 2️⃣ | System Packages | LibreOffice Writer + Thai language packs (`libthai`, `hunspell-th`) |
| 3️⃣ | Thai Fonts | คัดลอก `THSarabunPSK*.ttf` → `/usr/share/fonts/` + rebuild font cache |
| 4️⃣ | LibreOffice Profile | สร้าง CTL profile: เปิด Thai locale, CTL Font, default = TH SarabunPSK |
| 5️⃣ | Font Substitution | Map ฟอนต์ที่ขาด → TH SarabunPSK (TH Sarabun New, Angsana New) |
| 6️⃣ | Dependencies | `npm install --production` (express, multer) |
| 7️⃣ | Application | คัดลอกโค้ดทั้งหมด + expose Port 3001 |
| 8️⃣ | Start | `CMD ["node", "server.js"]` |

---

## 🐳 Docker Configuration

### Dockerfile Breakdown

```mermaid
graph TB
    subgraph BASE["📦 Base Image"]
        B1["node:20-bullseye-slim"]
    end

    subgraph SYSTEM["🔧 System Layer"]
        S1["LibreOffice Writer"]
        S2["libreoffice-l10n-th<br/>(Thai localization)"]
        S3["libthai0 + libthai-data<br/>(Thai word breaking)"]
        S4["hunspell-th<br/>(Thai spell check)"]
        S5["fontconfig<br/>(Font management)"]
    end

    subgraph FONTS["🔤 Font Layer"]
        F1["THSarabunPSK-Regular.ttf"]
        F2["THSarabunPSK-Bold.ttf"]
        F3["THSarabunPSK-Italic.ttf"]
        F4["THSarabunPSK-BoldItalic.ttf"]
        F5["fc-cache -fv"]
    end

    subgraph PROFILE["⚙️ LibreOffice Profile"]
        P1["Default Locale: th"]
        P2["CTL Font: enabled"]
        P3["CTL Sequence Checking: enabled"]
        P4["Default CTL Font: TH SarabunPSK"]
    end

    subgraph FONTCONFIG["🔀 Font Substitution"]
        FC1["TH Sarabun New → TH SarabunPSK"]
        FC2["TH SarabunIT๙ → TH SarabunPSK"]
        FC3["Angsana New → TH SarabunPSK"]
    end

    subgraph APP["📱 Application"]
        A1["npm install --production"]
        A2["COPY . ."]
        A3["EXPOSE 3001"]
        A4["CMD: node server.js"]
    end

    BASE --> SYSTEM --> FONTS --> PROFILE --> FONTCONFIG --> APP

    style BASE fill:#0d1b2a,stroke:#1b263b,color:#e0e0e0
    style SYSTEM fill:#1b2838,stroke:#2a4066,color:#e0e0e0
    style FONTS fill:#2d1b4e,stroke:#4a2d7a,color:#e0e0e0
    style PROFILE fill:#3d2b1a,stroke:#5a3d2a,color:#e0e0e0
    style FONTCONFIG fill:#1a2e1a,stroke:#2d4a2d,color:#e0e0e0
    style APP fill:#132a13,stroke:#31572c,color:#e0e0e0
```

---

## 🔤 Thai Font & Language Support

### ปัญหาที่แก้ไข

| ปัญหา | สาเหตุ | วิธีแก้ |
|--------|-------|--------|
| ตัวอักษรไทยไม่แสดง | ไม่มีฟอนต์ไทยใน Container | ติดตั้ง TH SarabunPSK ใน Docker |
| ตัดคำไทยไม่ถูกต้อง | ไม่มี `libthai` library | ติดตั้ง `libthai0` + `libthai-data` |
| ฟอนต์ไม่ตรงกับ Template | Template ใช้ TH Sarabun New แต่ Container มี TH SarabunPSK | สร้าง fontconfig substitution rules |
| ตัวอักษรกระจาย (justify) | LibreOffice Thai distribute ทำงานผิดปกติ | HR-PDF ฝั่ง caller: XML Patch เปลี่ยน alignment เป็น `left` |

### Font Substitution Map

```
TH Sarabun New    ──→  TH SarabunPSK
TH SarabunIT๙     ──→  TH SarabunPSK
Angsana New       ──→  TH SarabunPSK
```

### LibreOffice CTL Profile

| Setting | Value | ผล |
|---------|-------|----|
| `DefaultLocale` | `th` | ตั้ง locale เป็นไทย |
| `CTLFont` | `true` | เปิดการใช้ฟอนต์ Complex Text Layout |
| `CTLSequenceChecking` | `true` | ตรวจสอบลำดับตัวอักษรไทย |
| `DefaultFontCTL` | `TH SarabunPSK` | ฟอนต์ default สำหรับข้อความ CTL |

---

## 🔗 Integration กับ HR-PDF

DOC2PDF ทำหน้าที่เป็น **Microservice** ที่ถูกเรียกจาก HR-PDF App (Vercel) เมื่อผู้ใช้ต้องการส่งออกเอกสาร DOCX เป็น PDF

```mermaid
sequenceDiagram
    actor User as 👤 ผู้ใช้ HR-PDF
    participant HRPDF as HR-PDF App<br/>(Vercel)
    participant Export as /api/export-document
    participant Blob as Vercel Blob
    participant DOC2PDF as DOC2PDF API<br/>(Render.com)

    User->>HRPDF: กดปุ่ม "ส่งออก PDF"
    HRPDF->>Export: GET ?responseId=xxx&format=pdf

    Export->>Blob: ดาวน์โหลด DOCX Template
    Blob-->>Export: DOCX file

    Note over Export: Docxtemplater:<br/>แทนที่ {tag} + แทรกลายเซ็น<br/>+ XML Patch (Thai alignment)

    Export->>DOC2PDF: POST /api/convert-to-pdf
    Note over Export,DOC2PDF: multipart/form-data<br/>ส่ง DOCX ที่ render แล้ว

    rect rgb(61, 43, 26)
        Note over DOC2PDF: 🐳 Docker Container
        DOC2PDF->>DOC2PDF: บันทึกไฟล์ → temp/
        DOC2PDF->>DOC2PDF: soffice --headless --convert-to pdf
        DOC2PDF->>DOC2PDF: อ่าน PDF + ลบไฟล์ชั่วคราว
    end

    DOC2PDF-->>Export: PDF file
    Export-->>HRPDF: PDF Response
    HRPDF-->>User: ดาวน์โหลด PDF สำเร็จ ✅
```

### Conversion Flow ภายใน DOC2PDF

```mermaid
graph LR
    A["📄 DOCX Upload<br/>(multipart/form-data)"] --> B["💾 บันทึกไฟล์<br/>(temp/ directory)"]
    B --> C["🔄 soffice CLI<br/>(LibreOffice headless)"]
    C --> D{"แปลงสำเร็จ?"}
    D -->|"✅ สำเร็จ"| E["📕 อ่าน PDF"]
    D -->|"❌ ล้มเหลว"| F["🗑️ ลบไฟล์ + ส่ง Error"]
    E --> G["📤 ส่ง PDF กลับ<br/>(res.download)"]
    G --> H["🗑️ ลบไฟล์ชั่วคราว<br/>(DOCX + PDF)"]

    style A fill:#1b2838,stroke:#2a4066,color:#e0e0e0
    style C fill:#3d2b1a,stroke:#5a3d2a,color:#e0e0e0
    style E fill:#132a13,stroke:#31572c,color:#e0e0e0
    style G fill:#132a13,stroke:#31572c,color:#e0e0e0
    style F fill:#4a1a1a,stroke:#6a2a2a,color:#e0e0e0
    style H fill:#2d2d2d,stroke:#555,color:#e0e0e0
```

---

## 📄 License

Private — Internal use only.
