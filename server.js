const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

const app = express();
const port = process.env.PORT || 3001;
const startTime = Date.now();
let requestCount = 0;
let successCount = 0;
let failCount = 0;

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
  const tempFiles = fs.readdirSync(path.join(__dirname, 'temp')).length;

  res.json({
    status: 'ok',
    service: 'DOC2PDF Conversion API',
    version: '1.0.0',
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

// Ensure temp directory exists
const tempDir = path.join(__dirname, 'temp');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir);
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

app.post('/api/convert-to-pdf', (req, res) => {
  requestCount++;
  upload.single('document')(req, res, async (err) => {
    if (err) {
      failCount++;
      return res.status(400).json({ success: false, error: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No document file provided.' });
    }

    const inputFilePath = req.file.path;

    try {
      console.log(`[Process] Converting ${req.file.originalname}...`);
      const pdfPath = await convertToPdf(inputFilePath);

      successCount++;
      res.download(pdfPath, req.file.originalname.replace(/\.docx?$/, '.pdf'), (downloadErr) => {
        if (downloadErr) {
          console.error('[Error] Failed to send file to client:', downloadErr);
          if (!res.headersSent) {
            res.status(500).json({ success: false, error: 'Failed to download the converted file.' });
          }
        }
        
        safeDeleteFile(inputFilePath);
        safeDeleteFile(pdfPath);
      });

    } catch (conversionErr) {
      failCount++;
      console.error('[Error] Document conversion failed:', conversionErr);
      safeDeleteFile(inputFilePath);
      return res.status(500).json({ success: false, error: 'An error occurred during document conversion.' });
    }
  });
});

app.listen(port, () => {
  console.log(`🚀 Conversion API is running on port ${port}`);
});
