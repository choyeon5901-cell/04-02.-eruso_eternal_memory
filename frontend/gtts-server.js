const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { execSync } = require('child_process');

const app = express();
const PORT = 3002;

app.use(cors());
app.use(express.json());

const TTS_DIR = path.join(__dirname, 'tts_audio');
if (!fs.existsSync(TTS_DIR)) {
  fs.mkdirSync(TTS_DIR, { recursive: true });
}

// 목소리 설정 (속도 조절로 다른 느낌)
const VOICE_CONFIGS = {
  'ko-KR-SunHiNeural':   { rate: '1.1', pitch: '+2%', name: '태연 (밝은)' },
  'ko-KR-JiEunNeural':   { rate: '0.85', pitch: '-5%', name: '지은 (차분)' },
  'ko-KR-SeoHyeonNeural': { rate: '0.9', pitch: '+0%', name: '서현 (격식)' },
  'ko-KR-InJoonNeural':  { rate: '0.8', pitch: '-8%', name: '인준 (안정)' },
  'ko-KR-MinJunNeural':  { rate: '0.85', pitch: '-3%', name: '민준 (따뜻)' },
  'ko-KR-JiMinNeural':   { rate: '1.2', pitch: '+5%', name: '지민 (밝음)' },
  // elderly/warm/formal은 다른 목소리로 매핑
  'elderly': 'ko-KR-JiEunNeural',
  'warm': 'ko-KR-MinJunNeural',
  'formal': 'ko-KR-SeoHyeonNeural',
  'female': 'ko-KR-SunHiNeural',
  'male': 'ko-KR-InJoonNeural',
  'child': 'ko-KR-JiMinNeural',
};

app.get('/api/tts/voices', (req, res) => {
  const voices = [
    { id: 'ko-KR-SunHiNeural', name: '태연 (밝은)', gender: 'F' },
    { id: 'ko-KR-JiEunNeural', name: '지은 (차분)', gender: 'F' },
    { id: 'ko-KR-SeoHyeonNeural', name: '서현 (격식)', gender: 'F' },
    { id: 'ko-KR-InJoonNeural', name: '인준 (안정)', gender: 'M' },
    { id: 'ko-KR-MinJunNeural', name: '민준 (따뜻)', gender: 'M' },
    { id: 'ko-KR-JiMinNeural', name: '지민 (밝음)', gender: 'C' },
  ];
  res.json({ success: true, voices });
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
    
    // gTTS Python 실행
    const pythonCode = `
from gtts import gTTS
tts = gTTS(text=${JSON.stringify(text)}, lang='ko', slow=False)
tts.save(${JSON.stringify(outputPath)})
`;
    
    const result = execSync(`python -c "${pythonCode.replace(/"/g, '\\"')}"`, {
      encoding: 'utf8',
      timeout: 30000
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
  console.log(`gTTS Server running on port ${PORT}`);
});
