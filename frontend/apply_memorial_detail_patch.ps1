$ErrorActionPreference = "Stop"

$target = "C:\GitHub\04-01. eruso_eternal_memory\frontend\src\pages\MemorialDetail.js"

if (!(Test-Path $target)) {
  Write-Host "파일을 찾을 수 없습니다: $target"
  exit 1
}

$content = Get-Content $target -Raw -Encoding UTF8

# 1) ResultBox 안전 처리
$content = [regex]::Replace(
  $content,
  'function ResultBox\(\{ title, lines \}\) \{\s*return <div className="result-box">\{title && <h3>\{title\}</h3>\}\{lines\.map\(\(line\) => <p key=\{line\}>\{line\}</p>\)\}</div>;\s*\}',
@'
function ResultBox({ title, lines }) {
  const safeLines = Array.isArray(lines) ? lines.filter((line) => line !== undefined && line !== null) : [];
  return (
    <div className="result-box">
      {title && <h3>{title}</h3>}
      {safeLines.length > 0 ? (
        safeLines.map((line, index) => <p key={`${String(line)}-${index}`}>{line}</p>)
      ) : (
        <p>표시할 세부 정보가 없습니다.</p>
      )}
    </div>
  );
}
'@
)

# 2) FaceRestorationResult 전체 교체
$faceStart = $content.IndexOf("function FaceRestorationResult")
$voiceStart = $content.IndexOf("function VoiceSynthesisResult")

if ($faceStart -lt 0 -or $voiceStart -lt 0 -or $voiceStart -le $faceStart) {
  Write-Host "FaceRestorationResult 또는 VoiceSynthesisResult 위치를 찾지 못했습니다."
  exit 1
}

$newFace = @'
function FaceRestorationResult({ data }) {
  if (!data) return null;

  const candidateImages = Array.isArray(data.candidate_images) ? data.candidate_images : [];
  const pipeline = Array.isArray(data.pipeline) ? data.pipeline : [];
  const moduleName = data.module || data.module_name || "안면 복원 MVP";
  const stage = data.stage || "MVP";
  const status = data.status || "completed";
  const estimatedSimilarity = data.estimated_similarity ?? data.similarity ?? "-";
  const targetSimilarity = data.target_similarity || "95% 이상";
  const summary = data.summary || "안면 복원 후보 생성 결과가 준비되었습니다.";
  const familyReviewNote = data.family_review_note || "가족 검수 후 공개 여부를 결정해 주세요.";

  return (
    <div className="restoration-result">
      <div className="restoration-summary">
        <strong>{moduleName}</strong>
        <span>{stage} · {status}</span>
      </div>
      <ResultBox
        title={`예상 유사도 ${estimatedSimilarity}% / 목표 ${targetSimilarity}`}
        lines={[summary, `반영 컨셉: ${data.concept_description || "미입력"}`, familyReviewNote]}
      />
      {candidateImages.length > 0 ? (
        <div className="restoration-module-grid">
          {candidateImages.map((candidate, index) => (
            <article key={candidate.label || `candidate-${index}`}>
              {candidate.image_url && (
                <img
                  className="candidate-preview-image"
                  src={getBackendAssetUrl(candidate.image_url)}
                  alt={candidate.label || "안면 복원 후보"}
                />
              )}
              <div className="module-title-row">
                <h4>{candidate.label || `후보 ${index + 1}`}</h4>
                <span>{candidate.similarity ?? "-"}%</span>
              </div>
              <p>{candidate.description || "후보 이미지 설명이 준비 중입니다."}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="status-text">아직 표시할 얼굴/표정 후보 이미지가 없습니다.</p>
      )}
      <ResultBox
        title="MVP 처리 파이프라인"
        lines={
          pipeline.length > 0
            ? pipeline.map((step) => `${step.step || "단계"}: ${step.result || step.status || "완료"}`)
            : ["입력 사진 확인", "얼굴 특징 분석", "가족 검수용 후보 생성 준비"]
        }
      />
    </div>
  );
}

'@

$content = $content.Substring(0, $faceStart) + $newFace + $content.Substring($voiceStart)

# 3) VoiceSynthesisResult 전체 교체
$voiceStart = $content.IndexOf("function VoiceSynthesisResult")
$exportStart = $content.IndexOf("export default MemorialDetail;")

if ($voiceStart -lt 0 -or $exportStart -lt 0 -or $exportStart -le $voiceStart) {
  Write-Host "VoiceSynthesisResult 또는 export 위치를 찾지 못했습니다."
  exit 1
}

$newVoice = @'
function VoiceSynthesisResult({ data }) {
  if (!data) return null;

  const dialoguePreview = Array.isArray(data.dialogue_preview) ? data.dialogue_preview : [];
  const safetyControls = Array.isArray(data.safety_controls) ? data.safety_controls : [];
  const moduleName = data.module || data.module_name || "음성·말투 프로필";
  const stage = data.stage || "MVP";
  const status = data.status || "completed";
  const sampleSeconds = data.sample_seconds ?? data.voice_sample_seconds ?? 0;
  const sampleRequirement = data.sample_requirement || "60초 이상 권장";
  const summary = data.summary || "업로드 음성 기반 말투 프로필 생성 결과가 준비되었습니다.";
  const previewScript = data.preview_script || data.script || "미리듣기 스크립트가 준비 중입니다.";

  return (
    <div className="restoration-result">
      <div className="restoration-summary">
        <strong>{moduleName}</strong>
        <span>{stage} · {status}</span>
      </div>
      <ResultBox
        title={`${sampleSeconds}초 확보 / 기준 ${sampleRequirement}`}
        lines={[summary, `반영 컨셉: ${data.concept_description || "미입력"}`, `미리듣기 스크립트: ${previewScript}`]}
      />
      {dialoguePreview.length > 0 ? (
        <div className="restoration-module-grid">
          {dialoguePreview.map((dialogue, index) => (
            <article key={dialogue.visitor || `dialogue-${index}`}>
              <div className="module-title-row">
                <h4>{dialogue.visitor || `대화 예시 ${index + 1}`}</h4>
                <span>응답</span>
              </div>
              <p>{dialogue.response || "응답 예시가 준비 중입니다."}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="status-text">아직 표시할 음성·말투 대화 예시가 없습니다.</p>
      )}
      <ResultBox
        title="안전 제어"
        lines={safetyControls.length > 0 ? safetyControls : ["유가족 동의 확인", "AI 생성 표시", "가족 검수 후 공개"]}
      />
    </div>
  );
}

'@

$content = $content.Substring(0, $voiceStart) + $newVoice + $content.Substring($exportStart)

# 4) 추가 위험 map 방어
$content = $content.Replace("data.scenes.map((scene) => (", "(Array.isArray(data.scenes) ? data.scenes : []).map((scene) => (")
$content = $content.Replace("steps.map((step) => (", "(Array.isArray(steps) ? steps : []).map((step) => (")
$content = $content.Replace("step.items.join(`", "(step.items || []).join(`")
$content = $content.Replace("step.items.join("", "")", "(step.items || []).join("", "")")
$content = $content.Replace("qnaPreview.map((dialogue) => (", "(Array.isArray(qnaPreview) ? qnaPreview : []).map((dialogue) => (")
$content = $content.Replace("data.safety_labeling.controls.join("", "")", "(data.safety_labeling.controls || []).join("", "")")
$content = $content.Replace("nlpResult.keywords.join("", "")", "(nlpResult.keywords || []).join("", "")")
$content = $content.Replace("contentResult.recommended_assets.join("", "")", "(contentResult.recommended_assets || []).join("", "")")

Set-Content -Path $target -Value $content -Encoding UTF8

Write-Host "패치 완료: $target"
Write-Host "검사 명령:"
Write-Host 'Select-String -Path .\src\pages\MemorialDetail.js -Pattern "candidate_images.map|pipeline.map|dialogue_preview.map"'
