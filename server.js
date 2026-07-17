const express = require('express');
const multer = require('multer');
const libre = require('libreoffice-convert');
const path = require('path');
const fs = require('fs');
const { promisify } = require('util');

const libreConvertAsync = promisify(libre.convert);

const app = express();
const port = process.env.PORT || 3001;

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

app.post('/api/convert-to-pdf', (req, res) => {
  upload.single('document')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ success: false, error: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No document file provided.' });
    }

    const inputFilePath = req.file.path;
    const outputFileName = `${req.file.filename}.pdf`;
    const outputFilePath = path.join(tempDir, outputFileName);

    try {
      const inputBuffer = fs.readFileSync(inputFilePath);

      console.log(`[Process] Converting ${req.file.originalname}...`);
      const pdfBuffer = await libreConvertAsync(inputBuffer, '.pdf', undefined);

      fs.writeFileSync(outputFilePath, pdfBuffer);

      res.download(outputFilePath, req.file.originalname.replace(/\.docx?$/, '.pdf'), (downloadErr) => {
        if (downloadErr) {
          console.error('[Error] Failed to send file to client:', downloadErr);
          if (!res.headersSent) {
            res.status(500).json({ success: false, error: 'Failed to download the converted file.' });
          }
        }
        
        safeDeleteFile(inputFilePath);
        safeDeleteFile(outputFilePath);
      });

    } catch (conversionErr) {
      console.error('[Error] Document conversion failed:', conversionErr);
      safeDeleteFile(inputFilePath);
      return res.status(500).json({ success: false, error: 'An error occurred during document conversion.' });
    }
  });
});

app.listen(port, () => {
  console.log(`🚀 Conversion API is running on port ${port}`);
});
