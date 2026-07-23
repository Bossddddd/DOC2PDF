const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { execFile } = require('child_process');

const app = express();
const port = process.env.PORT || 3001;
const startTime = Date.now();
let requestCount = 0;
let successCount = 0;
let failCount = 0;

// ========================
// Conversion Queue — ป้องกัน LibreOffice ทำงานพร้อมกันหลาย process
// ========================
class ConversionQueue {
  constructor(concurrency = 1) {
    this.concurrency = concurrency;
    this.running = 0;
    this.queue = [];
  }

  add(task) {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject });
      this._process();
    });
  }

  async _process() {
    if (this.running >= this.concurrency || this.queue.length === 0) return;

    this.running++;
    const { task, resolve, reject } = this.queue.shift();

    try {
      const result = await task();
      resolve(result);
    } catch (err) {
      reject(err);
    } finally {
      this.running--;
      this._process();
    }
  }

  get pending() {
    return this.queue.length;
  }
}

const conversionQueue = new ConversionQueue(1);

// ========================
// PDF Result Cache — ไม่แปลงซ้ำถ้า input เหมือนเดิม
// ========================
const pdfCache = new Map();
const CACHE_MAX_SIZE = 50;         // เก็บสูงสุด 50 ไฟล์
const CACHE_TTL = 30 * 60 * 1000;  // 30 นาที

function getCacheKey(buffer) {
  return crypto.createHash('md5').update(buffer).digest('hex');
}

function getCachedPdf(key) {
  const entry = pdfCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > CACHE_TTL) {
    pdfCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCachedPdf(key, buffer) {
  // ลบ entry เก่าถ้าเต็ม
  if (pdfCache.size >= CACHE_MAX_SIZE) {
    const oldestKey = pdfCache.keys().next().value;
    pdfCache.delete(oldestKey);
  }
  pdfCache.set(key, { data: buffer, cachedAt: Date.now() });
}

// CORS — allow requests from any origin (for API docs testing)
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Serve static docs page
app.use(express.static(path.join(__dirname, 'public')));

// ========================
// Health Check & Status
// ========================

/** GET /api/health — lightweight liveness probe */
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

/** GET /api/status — detailed server status */
app.get('/api/status', (req, res) => {
  const uptimeMs = Date.now() - startTime;
  const mem = process.memoryUsage();
  const tempFiles = fs.readdirSync(tempDir).filter(f => !f.startsWith('.')).length;

  res.json({
    status: 'ok',
    service: 'DOC2PDF Conversion API',
    version: '1.1.0',
    uptime: {
      ms: uptimeMs,
      human: formatUptime(uptimeMs),
    },
    memory: {
      rss: formatBytes(mem.rss),
      heapUsed: formatBytes(mem.heapUsed),
      heapTotal: formatBytes(mem.heapTotal),
    },
    requests: {
      total: requestCount,
      success: successCount,
      failed: failCount,
    },
    queue: {
      pending: conversionQueue.pending,
      running: conversionQueue.running,
    },
    cache: {
      entries: pdfCache.size,
      maxSize: CACHE_MAX_SIZE,
    },
    tempFiles,
    environment: {
      nodeVersion: process.version,
      platform: process.platform,
      port,
    },
    timestamp: new Date().toISOString(),
  });
});

function formatUptime(ms) {
  const s = Math.floor(ms / 1000) % 60;
  const m = Math.floor(ms / 60000) % 60;
  const h = Math.floor(ms / 3600000) % 24;
  const d = Math.floor(ms / 86400000);
  return `${d}d ${h}h ${m}m ${s}s`;
}

function formatBytes(bytes) {
  return (bytes / 1024 / 1024).toFixed(2) + ' MB';
}

// ========================
// Temp directory — รองรับ tmpfs ผ่าน ENV
// ========================
const tempDir = process.env.TEMP_DIR || path.join(__dirname, 'temp');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, tempDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 20 * 1024 * 1024 }, 
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.doc' && ext !== '.docx') {
      return cb(new Error('Only Word documents (.doc, .docx) are allowed'));
    }
    cb(null, true);
  }
});

const safeDeleteFile = (filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    fs.unlink(filePath, (err) => {
      if (err) console.error(`[Error] Failed to delete file: ${filePath}`, err);
      else console.log(`[Cleaned] Deleted file: ${filePath}`);
    });
  }
};

/**
 * แปลง DOCX → PDF โดยเรียก soffice ตรงๆ พร้อม custom profile ที่เปิด CTL Thai
 */
function convertToPdf(inputFilePath) {
  return new Promise((resolve, reject) => {
    const outDir = path.dirname(inputFilePath);
    const profilePath = 'file:///tmp/libreoffice-profile';

    const args = [
      `-env:UserInstallation=${profilePath}`,
      '--headless',
      '--norestore',
      '--convert-to', 'pdf:writer_pdf_Export',
      '--outdir', outDir,
      inputFilePath,
    ];

    console.log(`[Process] Running: soffice ${args.join(' ')}`);

    execFile('/usr/bin/soffice', args, { timeout: 60000 }, (error, stdout, stderr) => {
      if (stdout) console.log(`[soffice stdout] ${stdout}`);
      if (stderr) console.log(`[soffice stderr] ${stderr}`);

      if (error) {
        console.error('[Error] soffice conversion failed:', error);
        return reject(error);
      }

      // soffice สร้างไฟล์ PDF ชื่อเดียวกับ input แต่เปลี่ยนนามสกุล
      const baseName = path.basename(inputFilePath, path.extname(inputFilePath));
      const pdfPath = path.join(outDir, baseName + '.pdf');

      if (!fs.existsSync(pdfPath)) {
        return reject(new Error('PDF output file not found after conversion'));
      }

      resolve(pdfPath);
    });
  });
}

// ========================
// Main Conversion Endpoint
// ========================
app.post('/api/convert-to-pdf', (req, res) => {
  requestCount++;
  upload.single('document')(req, res, async (err) => {
    if (err) {
      failCount++;
      return res.status(400).json({ success: false, error: err.message });
    }

    if (!req.file) {
      failCount++;
      return res.status(400).json({ success: false, error: 'No document file provided.' });
    }

    const inputFilePath = req.file.path;

    try {
      // ตรวจ cache ก่อน — ถ้าเคยแปลงไฟล์เดียวกัน ส่ง cached PDF กลับทันที
      const fileBuffer = fs.readFileSync(inputFilePath);
      const cacheKey = getCacheKey(fileBuffer);
      const cachedPdf = getCachedPdf(cacheKey);

      if (cachedPdf) {
        console.log(`[Cache] HIT for ${req.file.originalname} (key: ${cacheKey.slice(0, 8)})`);
        safeDeleteFile(inputFilePath);
        successCount++;
        return res
          .set({
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="${req.file.originalname.replace(/\.docx?$/, '.pdf')}"`,
            'X-Cache': 'HIT',
          })
          .send(cachedPdf);
      }

      // ส่งเข้า queue — ป้องกัน LibreOffice ทำงานพร้อมกันหลาย process
      console.log(`[Process] Converting ${req.file.originalname} (queue: ${conversionQueue.pending} pending)...`);
      const pdfPath = await conversionQueue.add(() => convertToPdf(inputFilePath));

      // อ่าน PDF แล้ว cache ไว้
      const pdfBuffer = fs.readFileSync(pdfPath);
      setCachedPdf(cacheKey, pdfBuffer);
      console.log(`[Cache] STORED for key: ${cacheKey.slice(0, 8)} (${pdfCache.size}/${CACHE_MAX_SIZE})`);

      successCount++;
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${req.file.originalname.replace(/\.docx?$/, '.pdf')}"`,
        'X-Cache': 'MISS',
      });
      res.send(pdfBuffer);

      // Cleanup temp files
      safeDeleteFile(inputFilePath);
      safeDeleteFile(pdfPath);

    } catch (conversionErr) {
      failCount++;
      console.error('[Error] Document conversion failed:', conversionErr);
      safeDeleteFile(inputFilePath);
      return res.status(500).json({ success: false, error: 'An error occurred during document conversion.' });
    }
  });
});

// ========================
// LibreOffice Warm-Up — ลด first-request latency
// ========================
async function warmUpLibreOffice() {
  try {
    console.log('[Warm-Up] Pre-warming LibreOffice...');
    // สร้าง minimal DOCX (valid ZIP with minimal content)
    const warmUpFile = path.join(tempDir, '_warmup.docx');

    // สร้าง minimal valid DOCX โดยใช้ PizZip pattern
    // DOCX = ZIP ที่มี word/document.xml + [Content_Types].xml + _rels/.rels
    const { execFileSync } = require('child_process');

    // ใช้ echo สร้างไฟล์ text ธรรมดาแล้วให้ soffice แปลงเป็น PDF (ง่ายกว่าสร้าง DOCX)
    fs.writeFileSync(warmUpFile, 'warm-up');

    // ลอง convert — ถ้า soffice ไม่อยู่ (dev mode) ก็ข้ามไป
    await convertToPdf(warmUpFile).catch(() => {});
    safeDeleteFile(warmUpFile);
    safeDeleteFile(warmUpFile.replace('.docx', '.pdf'));
    console.log('[Warm-Up] LibreOffice pre-warmed ✅');
  } catch (e) {
    console.log('[Warm-Up] Skipped (non-critical):', e.message);
  }
}

// ========================
// Keep-Alive — ป้องกัน Render.com ปิด container เมื่อ idle
// ========================
function startKeepAlive() {
  const selfUrl = process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`;
  const INTERVAL = 14 * 60 * 1000; // ทุก 14 นาที

  setInterval(() => {
    fetch(`${selfUrl}/api/health`)
      .then(() => console.log('[Keep-Alive] Ping OK'))
      .catch(() => console.log('[Keep-Alive] Ping failed (non-critical)'));
  }, INTERVAL);

  console.log(`[Keep-Alive] Self-ping every 14 min → ${selfUrl}/api/health`);
}

// ========================
// Start Server
// ========================
app.listen(port, () => {
  console.log(`🚀 Conversion API v1.1.0 is running on port ${port}`);
  console.log(`📁 Temp directory: ${tempDir}`);

  // Warm up LibreOffice ให้พร้อมก่อนรับ request แรก
  warmUpLibreOffice();

  // เริ่ม self-ping เพื่อป้องกัน cold start
  startKeepAlive();
});
