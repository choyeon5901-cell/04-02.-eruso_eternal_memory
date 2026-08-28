const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

const app = express();
const PORT = 3002;

app.use(cors());
app.use(express.json());

// Windows 프록시 설정 확인 및 적용
function getProxySettings() {
  try {
    const result = execSync('netsh winhttp show proxy', { encoding: 'utf8' });
    console.log('Proxy settings:', result);
    return result;
  } catch (e) {
    return null;
  }
}

getProxySettings();

const TTS_DIR = path.join(__dirname, 'tts_audio');
if (!fs.existsSync(TTS_DIR)) {
  fs.mkdirSync(TTS_DIR, { recursive: true });
}

const KO_VOICES = {
  'ko-KR-SunHiNeural':   { name: '태연', gender: 'F' },
  'ko-KR-JiEunNeural':   { name: '지은', gender: 'F' },
  'ko-KR-SeoHyeonNeural': { name: '서현', gender: 'F' },
  'ko-KR-InJoonNeural':  { name: '인준', gender: 'M' },
  'ko-KR-MinJunNeural':  { name: '민준', gender: 'M' },
  'ko-KR-JiMinNeural':   { name: '지민', gender: 'C' },
};

app.get('/api/tts/voices', (req, res) => {
  res.json({
    success: true,
    voices: Object.entries(KO_VOICES).map(([id, info]) => ({ id, ...info }))
  });
});

app.post('/api/tts', async (req, res) => {
  try {
    const { text, voice = 'ko-KR-JiEunNeural' } = req.body;
    
    if (!text) {
      return res.status(400).json({ success: false, error: 'Text required' });
    }
    
    const id = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const filename = `${id}.mp3`;
    const outputPath = path.join(TTS_DIR, filename);
    
    // edge-tts CLI 실행 (CMD에서 작동하는 명령)
    const escapedText = text.replace(/"/g, '\\"');
    const cmd = `python -m edge_tts -t "${escapedText}" -v ${voice} --write-media "${outputPath}"`;
    
    console.log('Running:', cmd);
    
    execSync(cmd, {
      encoding: 'utf8',
      timeout: 30000,
      windowsHide: true
    });
    
    if (!fs.existsSync(outputPath)) {
      throw new Error('File not created');
    }
    
    res.json({ success: true, audio_url: `/tts_audio/${filename}` });
    
  } catch (error) {
    console.error('TTS Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

app.use('/tts_audio', express.static(TTS_DIR));

// 정리
setInterval(() => {
  try {
    const files = fs.readdirSync(TTS_DIR);
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    files.forEach(file => {
      if (file.startsWith('_')) return;
      const filePath = path.join(TTS_DIR, file);
      const stats = fs.statSync(filePath);
      if (stats.mtimeMs < oneHourAgo) {
        fs.unlinkSync(filePath);
      }
    });
  } catch (e) {}
}, 10 * 60 * 1000);

app.listen(PORT, () => {
  console.log(`Edge-TTS Server running on port ${PORT}`);
  console.log('Available Korean voices:', Object.keys(KO_VOICES).join(', '));
  getProxySettings();
});
