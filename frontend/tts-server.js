const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

const app = express();
const PORT = 3002;

app.use(cors());
app.use(express.json());

const TTS_DIR = path.join(__dirname, 'tts_audio');
if (!fs.existsSync(TTS_DIR)) {
  fs.mkdirSync(TTS_DIR, { recursive: true });
}

// 4가지 목소리 설정
const VOICE_CONFIG = {
  female:   { tts: 'gtts', name: '👩 여성 목소리' },
  male:     { tts: 'edge', edgeVoice: 'ko-KR-InJoonNeural', name: '👨 남성 목소리' },
  elderly:  { tts: 'gtts', name: '👴 고령 목소리' },
  child:    { tts: 'gtts', name: '👧 아이 목소리' },
};

app.get('/api/tts/voices', (req, res) => {
  res.json({
    success: true,
    voices: [
      { id: 'female', name: '👩 여성 목소리' },
      { id: 'male', name: '👨 남성 목소리' },
      { id: 'elderly', name: '👴 고령 목소리' },
      { id: 'child', name: '👧 아이 목소리' },
    ]
  });
});

app.post('/api/tts', async (req, res) => {
  try {
    const { text, voice = 'elderly' } = req.body;
    
    if (!text) {
      return res.status(400).json({ success: false, error: 'Text required' });
    }
    
    const id = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const filename = `${id}.mp3`;
    const outputPath = path.join(TTS_DIR, filename);
    
    const cfg = VOICE_CONFIG[voice] || VOICE_CONFIG.elderly;
    const escapedText = text.replace(/'/g, "''").replace(/"/g, '\\"');
    
    if (cfg.tts === 'gtts') {
      // gTTS - 여성/고령/아이
      const cmd = `python -c "from gtts import gTTS; tts = gTTS('${escapedText}', lang='ko'); tts.save(r'${outputPath.replace(/\\/g, '\\\\')}')"`;
      execSync(cmd, { timeout: 30000 });
    } else {
      // Edge-TTS - 남성
      const cmd = `python -X utf8 -m edge_tts -t "${escapedText}" -v ${cfg.edgeVoice} --write-media "${outputPath}"`;
      execSync(cmd, { encoding: 'utf8', timeout: 30000 });
    }
    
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

setInterval(() => {
  try {
    const files = fs.readdirSync(TTS_DIR);
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    files.forEach(file => {
      const filePath = path.join(TTS_DIR, file);
      const stats = fs.statSync(filePath);
      if (stats.mtimeMs < oneHourAgo) {
        fs.unlinkSync(filePath);
      }
    });
  } catch (e) {}
}, 10 * 60 * 1000);

app.listen(PORT, () => {
  console.log(`TTS Server running on port ${PORT}`);
  console.log('4 voices: female, male, elderly, child');
});
