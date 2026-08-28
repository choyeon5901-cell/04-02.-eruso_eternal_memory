// pyttsx3-server.js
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

// 목소리 설정 (속도/톤으로 다른 느낌)
const VOICE_CONFIGS = {
  'ko-KR-SunHiNeural':   { rate: 160, pitch: 1.1, name: '태연 (밝은)' },
  'ko-KR-JiEunNeural':   { rate: 130, pitch: 0.95, name: '지은 (차분)' },
  'ko-KR-SeoHyeonNeural': { rate: 140, pitch: 1.0, name: '서현 (격식)' },
  'ko-KR-InJoonNeural':  { rate: 120, pitch: 0.9, name: '인준 (안정)' },
  'ko-KR-MinJunNeural':  { rate: 130, pitch: 0.95, name: '민준 (따뜻)' },
  'ko-KR-JiMinNeural':   { rate: 170, pitch: 1.2, name: '지민 (밝음)' },
  'elderly': 'ko-KR-JiEunNeural',
  'warm': 'ko-KR-MinJunNeural',
  'formal': 'ko-KR-SeoHyeonNeural',
  'female': 'ko-KR-SunHiNeural',
  'male': 'ko-KR-InJoonNeural',
  'child': 'ko-KR-JiMinNeural',
};

app.get('/api/tts/voices', (req, res) => {
  res.json({
    success: true,
    voices: Object.entries(VOICE_CONFIGS)
      .filter(([k]) => k.includes('-'))
      .map(([id, cfg]) => ({ id, name: cfg.name }))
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
    
    // voice 설정 가져오기
    const voiceKey = VOICE_CONFIGS[voice] ? voice : 'elderly';
    const cfg = VOICE_CONFIGS[voiceKey] || VOICE_CONFIGS['elderly'];
    
    // pyttsx3 Python 코드 실행
    const escapedText = text.replace(/'/g, "''");
    const pythonCode = `import pyttsx3; e = pyttsx3.init(); e.setProperty('rate', ${cfg.rate}); e.save_to_file('${escapedText}', r'${outputPath.replace(/\\/g, '\\\\')}'); e.runAndWait()`;
    
    execSync(`python -c "${pythonCode}"`, { timeout: 30000 });
    
    // 파일 생성 대기
    let attempts = 0;
    while (!fs.existsSync(outputPath) && attempts < 10) {
      require('child_process').execSync('timeout /t 1 /nobreak >nul', { windowsHide: true });
      attempts++;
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

// 정리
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
  console.log(`pyttsx3 Server running on port ${PORT}`);
});
