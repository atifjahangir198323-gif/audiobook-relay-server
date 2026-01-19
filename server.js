
import express from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { execFileSync, execSync } from 'child_process';

const app = express();
const PORT = process.env.PORT || 8080;

// Temp upload folder
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync('uploads', { recursive: true });
      cb(null, 'uploads');
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname) || '.pdf';
      cb(null, 'file_' + Date.now() + ext);
    }
  }),
  limits: { fileSize: 210 * 1024 * 1024 } // ~210MB safety
});

// Helpers
function getPageCount(pdfPath){
  // uses pdfinfo (poppler-utils)
  const out = execSync('pdfinfo "' + pdfPath.replace(/"/g,'\\"') + '"').toString();
  const m = out.match(/Pages:\s+(\d+)/);
  return m ? parseInt(m[1],10) : 0;
}

function extractTextPage(pdfPath, page){
  // pdftotext -f page -l page -layout -q pdf -
  try{
    const out = execSync(`pdftotext -f ${page} -l ${page} -layout -nopgbrk -q "${pdfPath}" -`);
    return out.toString('utf8');
  }catch(e){
    return '';
  }
}

function ocrPageWithTesseract(pdfPath, page){
  // Render to PNG: pdftoppm -f page -l page -r 200 -png pdf outprefix
  const work = fs.mkdtempSync(path.join('uploads', 'work_'));
  const prefix = path.join(work, 'pg');
  try{
    execSync(`pdftoppm -f ${page} -l ${page} -r 200 -png "${pdfPath}" "${prefix}"`);
    // Result file is like prefix-1.png or prefix-001.png depending on tool version
    let img = `${prefix}-1.png`;
    if(!fs.existsSync(img)){
      const files = fs.readdirSync(work).filter(f=>f.endsWith('.png'));
      if(files.length>0) img = path.join(work, files[0]);
    }
    const out = execSync(`tesseract "${img}" stdout -l eng+urd --oem 1 --psm 3`);
    return out.toString('utf8');
  }finally{
    fs.rmSync(work, { recursive: true, force: true });
  }
}

function chunkByPages(pagesText, chunkSize){
  const result = [];
  for(let i=0;i<pagesText.length;i+=chunkSize){
    const slice = pagesText.slice(i, i+chunkSize).join('\n');
    result.push({ chapter: (i/chunkSize)+1, fromPage: i+1, toPage: Math.min(i+chunkSize, pagesText.length), text: slice });
  }
  return result;
}

app.post('/process', upload.single('pdf'), async (req, res) => {
  const mode = (req.query.mode || 'hybrid').toLowerCase();
  const chunkSize = parseInt(req.query.chunk || '200', 10);

  if(!req.file){
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const pdfPath = req.file.path;
  try{
    const totalPages = getPageCount(pdfPath);
    if(!totalPages) return res.status(400).json({ error: 'Could not read PDF (no pages detected). Ensure Poppler is installed.'});

    // Hybrid logic: try text first; if too short, run OCR
    const pagesText = [];
    for(let p=1;p<=totalPages;p++){
      let t = extractTextPage(pdfPath, p);
      if(!t || t.trim().length < 25 || /\u0000/.test(t)){
        if(mode === 'fast'){
          // keep empty
          t = '';
        }else if(mode === 'ocr'){
          t = ocrPageWithTesseract(pdfPath, p);
        }else{
          // hybrid
          t = ocrPageWithTesseract(pdfPath, p);
        }
      }
      pagesText.push(t);
    }

    const chapters = chunkByPages(pagesText, chunkSize);
    res.json({ pages: totalPages, chapterSize: chunkSize, chapters });
  }catch(err){
    console.error(err);
    res.status(500).json({ error: 'Processing failed', details: String(err) });
  }finally{
    // cleanup upload
    fs.rmSync(pdfPath, { force: true });
  }
});

app.get('/', (req,res)=>{
  res.send('Audiobook Relay is running. POST /process with form-data field "pdf".');
});

app.listen(PORT, ()=> console.log('Relay server listening on port ' + PORT));
