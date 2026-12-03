import { removeBackground } from 'https://esm.sh/@imgly/background-removal@1.5.5';

const els = {
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  selectFileBtn: document.getElementById('selectFileBtn'),
  sampleBtn: document.getElementById('sampleBtn'),
  workspace: document.getElementById('workspace'),
  fileName: document.getElementById('fileName'),
  fileDimensions: document.getElementById('fileDimensions'),
  outputSize: document.getElementById('outputSize'),
  stage: document.getElementById('stage'),
  loadingOverlay: document.getElementById('loadingOverlay'),
  loadingTitle: document.getElementById('loadingTitle'),
  loadingDetail: document.getElementById('loadingDetail'),
  progressBar: document.getElementById('progressBar'),
  originalImg: document.getElementById('originalImg'),
  resultImg: document.getElementById('resultImg'),
  originalClip: document.getElementById('originalClip'),
  compareContainer: document.getElementById('compareContainer'),
  compareDivider: document.getElementById('compareDivider'),
  newImageBtn: document.getElementById('newImageBtn'),
  reprocessBtn: document.getElementById('reprocessBtn'),
  downloadBtn: document.getElementById('downloadBtn'),
  modelSelect: document.getElementById('modelSelect'),
  boostContrastCheck: document.getElementById('boostContrastCheck'),
  modeCompareBtn: document.getElementById('modeCompareBtn'),
  modeRetouchBtn: document.getElementById('modeRetouchBtn'),
  retouchTools: document.getElementById('retouchTools'),
  brushRestoreBtn: document.getElementById('brushRestoreBtn'),
  brushEraseBtn: document.getElementById('brushEraseBtn'),
  shapeBrushBtn: document.getElementById('shapeBrushBtn'),
  shapeBucketBtn: document.getElementById('shapeBucketBtn'),
  brushSizeGroup: document.getElementById('brushSizeGroup'),
  bucketToleranceGroup: document.getElementById('bucketToleranceGroup'),
  brushSizeRange: document.getElementById('brushSizeRange'),
  brushSizeVal: document.getElementById('brushSizeVal'),
  bucketToleranceRange: document.getElementById('bucketToleranceRange'),
  bucketToleranceVal: document.getElementById('bucketToleranceVal'),
  undoBrushBtn: document.getElementById('undoBrushBtn'),
  brushCursor: document.getElementById('brushCursor'),
  featherRange: document.getElementById('featherRange'),
  featherVal: document.getElementById('featherVal'),
  customBgColor: document.getElementById('customBgColor'),
  swatches: Array.from(document.querySelectorAll('.swatch[data-bg]')),
  errorBanner: document.getElementById('errorBanner'),
  errorText: document.getElementById('errorText'),
  closeErrorBtn: document.getElementById('closeErrorBtn'),
};

const state = {
  sourceBlob: null,
  sourceUrl: null,
  sourceImg: null,
  originalCanvas: null,
  workingCanvas: null,
  rawResultBlob: null,
  finalResultBlob: null,
  resultUrl: null,
  baseName: 'imagen',
  width: 0,
  height: 0,
  isProcessing: false,
  splitPercent: 50,
  mode: 'compare', // 'compare' | 'retouch'
  brushTool: 'restore', // 'restore' | 'erase'
  retouchShape: 'brush', // 'brush' | 'bucket'
  brushSize: 28,
  bucketTolerance: 24,
  undoStack: [],
};

function showError(message) {
  els.errorText.textContent = message;
  els.errorBanner.classList.remove('hidden');
}

function hideError() {
  els.errorBanner.classList.add('hidden');
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function setDividerPosition(percent) {
  const clamped = Math.max(0, Math.min(100, percent));
  state.splitPercent = clamped;
  els.originalClip.style.clipPath = `inset(0 ${100 - clamped}% 0 0)`;
  els.compareDivider.style.left = `${clamped}%`;
  els.compareDivider.setAttribute('aria-valuenow', String(Math.round(clamped)));
}

function setControlsEnabled(enabled) {
  els.downloadBtn.disabled = !enabled;
  els.reprocessBtn.disabled = !enabled;
  els.featherRange.disabled = !enabled;
  els.modeRetouchBtn.disabled = !enabled;
}

function setMode(mode) {
  state.mode = mode;
  const isRetouch = mode === 'retouch';
  els.modeCompareBtn.classList.toggle('active', !isRetouch);
  els.modeCompareBtn.setAttribute('aria-selected', String(!isRetouch));
  els.modeRetouchBtn.classList.toggle('active', isRetouch);
  els.modeRetouchBtn.setAttribute('aria-selected', String(isRetouch));
  els.retouchTools.classList.toggle('hidden', !isRetouch);
  els.compareContainer.classList.toggle('retouch-active', isRetouch);

  els.originalClip.classList.toggle('hidden', isRetouch);
  els.compareDivider.classList.toggle('hidden', isRetouch);
  document.querySelectorAll('.tag').forEach((t) => t.classList.toggle('hidden', isRetouch));

  if (!isRetouch) {
    els.brushCursor.classList.add('hidden');
  }
}

async function loadImageDimensions(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight, img });
    img.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    img.src = url;
  });
}

async function handleNewFile(fileOrBlob, filename = 'imagen.png') {
  hideError();
  if (!fileOrBlob || !fileOrBlob.type.startsWith('image/')) {
    showError('Por favor selecciona un archivo de imagen válido (PNG, JPG, WebP o AVIF).');
    return;
  }

  if (state.sourceUrl) URL.revokeObjectURL(state.sourceUrl);
  if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);

  state.sourceBlob = fileOrBlob;
  state.sourceUrl = URL.createObjectURL(fileOrBlob);
  state.rawResultBlob = null;
  state.finalResultBlob = null;
  state.resultUrl = null;
  state.baseName = filename.replace(/\.[^/.]+$/, '') || 'imagen';

  els.fileName.textContent = filename;
  els.outputSize.classList.add('hidden');
  els.featherRange.value = '0';
  els.featherVal.textContent = '0';

  try {
    const { width, height, img } = await loadImageDimensions(state.sourceUrl);
    state.width = width;
    state.height = height;
    state.sourceImg = img;

    const origCanvas = document.createElement('canvas');
    origCanvas.width = width;
    origCanvas.height = height;
    origCanvas.getContext('2d').drawImage(img, 0, 0);
    state.originalCanvas = origCanvas;
    state.undoStack = [];
    els.undoBrushBtn.disabled = true;

    els.fileDimensions.textContent = `${width} × ${height} px`;
  } catch (err) {
    showError(err.message);
    return;
  }

  setMode('compare');
  els.originalImg.src = state.sourceUrl;
  els.resultImg.src = state.sourceUrl;
  setDividerPosition(50);

  els.dropZone.classList.add('hidden');
  els.workspace.classList.remove('hidden');

  await processCurrentImage();
}

function updateProgress(key, current, total) {
  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
  els.progressBar.style.width = `${pct}%`;

  if (key.startsWith('fetch:')) {
    els.loadingTitle.textContent = 'Descargando modelo de IA…';
    els.loadingDetail.textContent = `Cargando recursos (${pct}%). Solo ocurre la primera vez.`;
  } else if (key.startsWith('compute:')) {
    els.loadingTitle.textContent = 'Eliminando el fondo en máxima calidad…';
    els.loadingDetail.textContent = `Procesando píxeles a resolución original (${state.width} × ${state.height} px)…`;
  }
}

async function createContrastBoostedBlob() {
  const canvas = document.createElement('canvas');
  canvas.width = state.width;
  canvas.height = state.height;
  const ctx = canvas.getContext('2d');
  ctx.filter = 'contrast(1.26) brightness(0.95) saturate(1.12)';
  ctx.drawImage(state.sourceImg, 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

async function compositeOriginalWithAlpha(maskBlob) {
  const tempUrl = URL.createObjectURL(maskBlob);
  try {
    const { img } = await loadImageDimensions(tempUrl);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = state.width;
    outCanvas.height = state.height;
    const outCtx = outCanvas.getContext('2d');
    outCtx.drawImage(img, 0, 0);
    outCtx.globalCompositeOperation = 'source-in';
    outCtx.drawImage(state.originalCanvas, 0, 0);
    return await new Promise((resolve) => outCanvas.toBlob(resolve, 'image/png'));
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

async function initWorkingCanvasFromBlob(blob) {
  const tempUrl = URL.createObjectURL(blob);
  try {
    const { img } = await loadImageDimensions(tempUrl);
    const wc = document.createElement('canvas');
    wc.width = state.width;
    wc.height = state.height;
    wc.getContext('2d').drawImage(img, 0, 0);
    state.workingCanvas = wc;
    state.undoStack = [];
    els.undoBrushBtn.disabled = true;
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

async function processCurrentImage() {
  if (!state.sourceBlob || state.isProcessing) return;
  state.isProcessing = true;
  setControlsEnabled(false);
  hideError();

  els.loadingOverlay.classList.remove('hidden');
  els.progressBar.style.width = '8%';
  els.loadingTitle.textContent = 'Preparando modelo de IA…';
  els.loadingDetail.textContent = 'Analizando la imagen localmente en tu navegador.';

  try {
    const model = els.modelSelect.value;
    const useBoost = els.boostContrastCheck.checked && state.sourceImg;
    const inputForAi = useBoost ? await createContrastBoostedBlob() : state.sourceBlob;

    let resultBlob = await removeBackground(inputForAi, {
      model,
      output: {
        format: 'image/png',
        quality: 1,
      },
      progress: (key, current, total) => updateProgress(key, current, total),
    });

    if (useBoost && state.originalCanvas) {
      resultBlob = await compositeOriginalWithAlpha(resultBlob);
    }

    state.rawResultBlob = resultBlob;
    await initWorkingCanvasFromBlob(resultBlob);
    await applyFeatherAndPreview(Number(els.featherRange.value));
    setDividerPosition(50);
  } catch (err) {
    console.error(err);
    showError(
      'Ocurrió un error al procesar la imagen con IA. Verifica tu conexión la primera vez que se descarga el modelo e inténtalo de nuevo.'
    );
  } finally {
    state.isProcessing = false;
    els.loadingOverlay.classList.add('hidden');
    setControlsEnabled(Boolean(state.finalResultBlob));
  }
}

async function applyFeatherAndPreview(featherPx) {
  if (!state.rawResultBlob) return;

  let outputBlob = state.rawResultBlob;

  if (featherPx > 0) {
    const tempUrl = URL.createObjectURL(state.rawResultBlob);
    try {
      const { img, width, height } = await loadImageDimensions(tempUrl);
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = width;
      maskCanvas.height = height;
      const maskCtx = maskCanvas.getContext('2d');
      maskCtx.filter = `blur(${featherPx}px)`;
      maskCtx.drawImage(img, 0, 0);

      const outCanvas = document.createElement('canvas');
      outCanvas.width = width;
      outCanvas.height = height;
      const outCtx = outCanvas.getContext('2d');
      outCtx.drawImage(maskCanvas, 0, 0);
      outCtx.globalCompositeOperation = 'source-in';
      outCtx.drawImage(img, 0, 0);

      outputBlob = await new Promise((resolve) =>
        outCanvas.toBlob((blob) => resolve(blob), 'image/png')
      );
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  }

  if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
  state.finalResultBlob = outputBlob;
  state.resultUrl = URL.createObjectURL(outputBlob);
  els.resultImg.src = state.resultUrl;

  els.outputSize.textContent = `PNG · ${formatBytes(outputBlob.size)}`;
  els.outputSize.classList.remove('hidden');
}

function downloadPng() {
  if (!state.finalResultBlob) return;
  const url = URL.createObjectURL(state.finalResultBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.baseName}-sin-fondo.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function createSampleImageBlob() {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 700;
  const ctx = canvas.getContext('2d');

  // Rich studio gradient background
  const bg = ctx.createLinearGradient(0, 0, 900, 700);
  bg.addColorStop(0, '#1e3a8a');
  bg.addColorStop(0.5, '#7c3aed');
  bg.addColorStop(1, '#db2777');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 900, 700);

  // Subtle floor shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(450, 560, 175, 32, 0, 0, Math.PI * 2);
  ctx.fill();

  // Foreground object: stylized ceramic vase / trophy
  const objGrad = ctx.createLinearGradient(310, 150, 590, 550);
  objGrad.addColorStop(0, '#fde047');
  objGrad.addColorStop(0.5, '#f97316');
  objGrad.addColorStop(1, '#ea580c');
  ctx.fillStyle = objGrad;

  ctx.beginPath();
  ctx.moveTo(390, 180);
  ctx.bezierCurveTo(360, 260, 290, 340, 330, 470);
  ctx.bezierCurveTo(355, 535, 545, 535, 570, 470);
  ctx.bezierCurveTo(610, 340, 540, 260, 510, 180);
  ctx.closePath();
  ctx.fill();

  // Rim highlight
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.ellipse(450, 180, 62, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glossy specular reflection
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.ellipse(395, 355, 22, 85, -0.15, 0, Math.PI * 2);
  ctx.fill();

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

// Event Listeners: File selection & Drag/Drop
els.selectFileBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  els.fileInput.click();
});

els.dropZone.addEventListener('click', () => els.fileInput.click());
els.dropZone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    els.fileInput.click();
  }
});

els.fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) handleNewFile(file, file.name);
  e.target.value = '';
});

['dragenter', 'dragover'].forEach((evt) => {
  els.dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    els.dropZone.classList.add('dragover');
  });
});

['dragleave', 'drop'].forEach((evt) => {
  els.dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    els.dropZone.classList.remove('dragover');
  });
});

els.dropZone.addEventListener('drop', (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (file) handleNewFile(file, file.name);
});

window.addEventListener('paste', (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const blob = item.getAsFile();
      if (blob) handleNewFile(blob, 'imagen-pegada.png');
      break;
    }
  }
});

els.sampleBtn.addEventListener('click', async (e) => {
  e.stopPropagation();
  const blob = await createSampleImageBlob();
  if (blob) handleNewFile(blob, 'ejemplo-estudio.png');
});

els.newImageBtn.addEventListener('click', () => {
  els.workspace.classList.add('hidden');
  els.dropZone.classList.remove('hidden');
  hideError();
});

els.reprocessBtn.addEventListener('click', () => processCurrentImage());
els.modelSelect.addEventListener('change', () => {
  if (state.sourceBlob) processCurrentImage();
});
els.boostContrastCheck.addEventListener('change', () => {
  if (state.sourceBlob) processCurrentImage();
});

els.modeCompareBtn.addEventListener('click', () => setMode('compare'));
els.modeRetouchBtn.addEventListener('click', () => {
  if (state.workingCanvas) setMode('retouch');
});

els.brushRestoreBtn.addEventListener('click', () => {
  state.brushTool = 'restore';
  els.brushRestoreBtn.classList.add('active');
  els.brushEraseBtn.classList.remove('active');
});

els.brushEraseBtn.addEventListener('click', () => {
  state.brushTool = 'erase';
  els.brushEraseBtn.classList.add('active');
  els.brushRestoreBtn.classList.remove('active');
});

els.brushSizeRange.addEventListener('input', () => {
  state.brushSize = Number(els.brushSizeRange.value);
  els.brushSizeVal.textContent = String(state.brushSize);
});

els.undoBrushBtn.addEventListener('click', async () => {
  if (!state.workingCanvas || state.undoStack.length === 0) return;
  const prev = state.undoStack.pop();
  state.workingCanvas.getContext('2d').putImageData(prev, 0, 0);
  els.undoBrushBtn.disabled = state.undoStack.length === 0;
  await syncWorkingCanvasToOutput();
});

async function syncWorkingCanvasToOutput() {
  if (!state.workingCanvas) return;
  state.rawResultBlob = await new Promise((resolve) =>
    state.workingCanvas.toBlob((blob) => resolve(blob), 'image/png')
  );
  await applyFeatherAndPreview(Number(els.featherRange.value));
}

function setRetouchShape(shape) {
  state.retouchShape = shape;
  const isBucket = shape === 'bucket';
  els.shapeBrushBtn.classList.toggle('active', !isBucket);
  els.shapeBucketBtn.classList.toggle('active', isBucket);
  els.brushSizeGroup.classList.toggle('hidden', isBucket);
  els.bucketToleranceGroup.classList.toggle('hidden', !isBucket);
  els.compareContainer.classList.toggle('bucket-mode', isBucket);
  if (isBucket) {
    els.brushCursor.classList.add('hidden');
  }
}

els.shapeBrushBtn.addEventListener('click', () => setRetouchShape('brush'));
els.shapeBucketBtn.addEventListener('click', () => setRetouchShape('bucket'));

els.bucketToleranceRange.addEventListener('input', () => {
  state.bucketTolerance = Number(els.bucketToleranceRange.value);
  els.bucketToleranceVal.textContent = String(state.bucketTolerance);
});

let featherTimer = null;
els.featherRange.addEventListener('input', () => {
  const val = Number(els.featherRange.value);
  els.featherVal.textContent = String(val);
  clearTimeout(featherTimer);
  featherTimer = setTimeout(() => applyFeatherAndPreview(val), 80);
});

els.downloadBtn.addEventListener('click', downloadPng);
els.closeErrorBtn.addEventListener('click', hideError);

// Preview background swatches
els.swatches.forEach((btn) => {
  btn.addEventListener('click', () => {
    els.swatches.forEach((b) => b.classList.remove('active'));
    document.querySelector('.swatch-custom')?.classList.remove('active');
    btn.classList.add('active');

    els.stage.style.background = '';
    els.stage.classList.remove('bg-checker', 'bg-dark', 'bg-light');
    els.stage.classList.add(`bg-${btn.dataset.bg}`);
  });
});

els.customBgColor.addEventListener('input', (e) => {
  els.swatches.forEach((b) => b.classList.remove('active'));
  e.target.closest('.swatch-custom')?.classList.add('active');
  els.stage.classList.remove('bg-checker', 'bg-dark', 'bg-light');
  els.stage.style.background = e.target.value;
});

// Before/After comparison slider & Retouch brush
let isDraggingSlider = false;
let isPainting = false;
let lastPaintPt = null;

function updateSliderFromClientX(clientX) {
  const rect = els.compareContainer.getBoundingClientRect();
  if (rect.width <= 0) return;
  const pct = ((clientX - rect.left) / rect.width) * 100;
  setDividerPosition(pct);
}

function getCanvasCoords(clientX, clientY) {
  const rect = els.resultImg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const scaleX = state.width / rect.width;
  const scaleY = state.height / rect.height;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
    displayX: clientX - rect.left,
    displayY: clientY - rect.top,
    scaleX,
  };
}

function updateBrushCursor(clientX, clientY) {
  if (state.mode !== 'retouch' || state.retouchShape !== 'brush') return;
  const rect = els.resultImg.getBoundingClientRect();
  if (rect.width <= 0) return;
  const displayDiameter = state.brushSize * (rect.width / state.width);
  const clampedDiameter = Math.max(8, displayDiameter);
  els.brushCursor.style.width = `${clampedDiameter}px`;
  els.brushCursor.style.height = `${clampedDiameter}px`;
  els.brushCursor.style.left = `${clientX - rect.left}px`;
  els.brushCursor.style.top = `${clientY - rect.top}px`;
  els.brushCursor.classList.remove('hidden');
}

function floodFillAt(startX, startY) {
  if (!state.workingCanvas || !state.originalCanvas) return false;
  const w = state.width;
  const h = state.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sx >= w || sy < 0 || sy >= h) return false;

  const wCtx = state.workingCanvas.getContext('2d');
  const oCtx = state.originalCanvas.getContext('2d');
  const wImg = wCtx.getImageData(0, 0, w, h);
  const oImg = oCtx.getImageData(0, 0, w, h);
  const wd = wImg.data;
  const od = oImg.data;

  const seedIdx = (sy * w + sx) * 4;
  const maxDiff = Math.round(state.bucketTolerance * 2.55);
  const isRestore = state.brushTool === 'restore';

  const sr = isRestore ? od[seedIdx] : wd[seedIdx];
  const sg = isRestore ? od[seedIdx + 1] : wd[seedIdx + 1];
  const sb = isRestore ? od[seedIdx + 2] : wd[seedIdx + 2];
  const sa = wd[seedIdx + 3];

  if (!isRestore && sa === 0) return false;

  state.undoStack.push(new ImageData(new Uint8ClampedArray(wd), w, h));
  if (state.undoStack.length > 8) state.undoStack.shift();
  els.undoBrushBtn.disabled = false;

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  const startPos = sy * w + sx;
  queue[tail++] = startPos;
  visited[startPos] = 1;

  while (head < tail) {
    const pos = queue[head++];
    const idx = pos * 4;

    if (isRestore) {
      wd[idx] = od[idx];
      wd[idx + 1] = od[idx + 1];
      wd[idx + 2] = od[idx + 2];
      wd[idx + 3] = od[idx + 3];
    } else {
      wd[idx + 3] = 0;
    }

    const px = pos % w;
    const py = (pos - px) / w;

    // 4-connected neighbors
    if (px > 0) tryPush(pos - 1);
    if (px < w - 1) tryPush(pos + 1);
    if (py > 0) tryPush(pos - w);
    if (py < h - 1) tryPush(pos + w);
  }

  function tryPush(nPos) {
    if (visited[nPos]) return;
    const nIdx = nPos * 4;
    if (isRestore) {
      if (
        Math.abs(od[nIdx] - sr) <= maxDiff &&
        Math.abs(od[nIdx + 1] - sg) <= maxDiff &&
        Math.abs(od[nIdx + 2] - sb) <= maxDiff
      ) {
        visited[nPos] = 1;
        queue[tail++] = nPos;
      }
    } else {
      if (
        wd[nIdx + 3] > 0 &&
        Math.abs(wd[nIdx] - sr) <= maxDiff &&
        Math.abs(wd[nIdx + 1] - sg) <= maxDiff &&
        Math.abs(wd[nIdx + 2] - sb) <= maxDiff &&
        Math.abs(wd[nIdx + 3] - sa) <= maxDiff
      ) {
        visited[nPos] = 1;
        queue[tail++] = nPos;
      }
    }
  }

  wCtx.putImageData(wImg, 0, 0);
  return true;
}

function paintBrushSegment(fromPt, toPt) {
  if (!state.workingCanvas || !state.originalCanvas) return;
  const ctx = state.workingCanvas.getContext('2d');
  const radius = state.brushSize / 2;
  const dist = Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y);
  const step = Math.max(1, radius * 0.25);
  const steps = Math.max(1, Math.ceil(dist / step));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = fromPt.x + (toPt.x - fromPt.x) * t;
    const y = fromPt.y + (toPt.y - fromPt.y) * t;

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.clip();

    if (state.brushTool === 'restore') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(state.originalCanvas, 0, 0);
    } else {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      ctx.fillRect(x - radius - 1, y - radius - 1, radius * 2 + 2, radius * 2 + 2);
    }
    ctx.restore();
  }
}

let previewUpdateRaf = null;
function scheduleLivePreview() {
  if (previewUpdateRaf) return;
  previewUpdateRaf = requestAnimationFrame(() => {
    previewUpdateRaf = null;
    if (!state.workingCanvas) return;
    els.resultImg.src = state.workingCanvas.toDataURL('image/png');
  });
}

els.compareDivider.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'compare') return;
  isDraggingSlider = true;
  els.compareDivider.setPointerCapture(e.pointerId);
  updateSliderFromClientX(e.clientX);
});

els.compareContainer.addEventListener('pointerdown', async (e) => {
  if (state.mode === 'compare') {
    if (e.target === els.compareDivider || els.compareDivider.contains(e.target)) return;
    isDraggingSlider = true;
    updateSliderFromClientX(e.clientX);
    return;
  }

  if (state.mode === 'retouch' && state.workingCanvas) {
    const pt = getCanvasCoords(e.clientX, e.clientY);
    if (!pt) return;

    if (state.retouchShape === 'bucket') {
      const changed = floodFillAt(pt.x, pt.y);
      if (changed) {
        await syncWorkingCanvasToOutput();
      }
      return;
    }

    const wCtx = state.workingCanvas.getContext('2d');
    state.undoStack.push(wCtx.getImageData(0, 0, state.width, state.height));
    if (state.undoStack.length > 8) state.undoStack.shift();
    els.undoBrushBtn.disabled = false;

    isPainting = true;
    lastPaintPt = pt;
    paintBrushSegment(pt, pt);
    scheduleLivePreview();
    updateBrushCursor(e.clientX, e.clientY);
  }
});

els.compareContainer.addEventListener('pointermove', (e) => {
  if (state.mode === 'retouch') {
    updateBrushCursor(e.clientX, e.clientY);
  }
});

els.compareContainer.addEventListener('pointerleave', () => {
  els.brushCursor.classList.add('hidden');
});

window.addEventListener('pointermove', (e) => {
  if (isDraggingSlider && state.mode === 'compare') {
    updateSliderFromClientX(e.clientX);
  } else if (isPainting && state.mode === 'retouch') {
    const pt = getCanvasCoords(e.clientX, e.clientY);
    if (!pt || !lastPaintPt) return;
    paintBrushSegment(lastPaintPt, pt);
    lastPaintPt = pt;
    scheduleLivePreview();
    updateBrushCursor(e.clientX, e.clientY);
  }
});

window.addEventListener('pointerup', async () => {
  isDraggingSlider = false;
  if (isPainting) {
    isPainting = false;
    lastPaintPt = null;
    await syncWorkingCanvasToOutput();
  }
});

els.compareDivider.addEventListener('keydown', (e) => {
  if (state.mode !== 'compare') return;
  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    setDividerPosition(state.splitPercent - 3);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    setDividerPosition(state.splitPercent + 3);
  }
});
