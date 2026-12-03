'use strict';

const byId = id => document.getElementById(id);
const mime = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };
const labels = { png: 'PNG', jpg: 'JPEG', webp: 'WebP', svg: 'SVG' };
const maxBytes = 20_000_000;
const maxEdge = 4096;
const fileInput = byId('input-file');
const form = byId('converter');
const target = byId('target');
const mode = byId('svg-mode');
const quality = byId('quality');
const button = byId('convert');
const sourcePreview = byId('source-preview');
const resultPreview = byId('result-preview');
const download = byId('download');
const drop = byId('drop-area');
const status = byId('status');
const error = byId('error');
const sample = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" rx="24" fill="#144d39"/><circle cx="236" cy="54" r="24" fill="#ddf49a"/><path d="M22 161 112 67l49 55 31-27 106 66v17H22z" fill="#a5d4a9"/><path d="m22 170 78-28 61 24 55-27 82 23v16H22z" fill="#6cb28e"/></svg>';
let source = null;
let outputUrl = null;
let revision = 0;
let busy = false;
let inputMode = 'file';
let outputMode = 'preview';
let svgText = null;
const inputEditor = byId('source-code');
const outputEditor = byId('result-code');
const copyButton = byId('copy-code');
const copyStatus = byId('copy-status');

function reflectOutput() {
  const showCode = outputMode === 'code';
  byId('view-code').setAttribute('aria-pressed', String(showCode));
  byId('view-preview').setAttribute('aria-pressed', String(!showCode));
  byId('result-preview-panel').hidden = showCode;
  byId('result-code-panel').hidden = !showCode;
  byId('empty-code').hidden = svgText !== null;
  byId('result-code-body').hidden = svgText === null;
  if (showCode && svgText !== null && !outputEditor.value) outputEditor.value = svgText;
  copyButton.hidden = svgText === null;
}

function selectOutput(view) {
  outputMode = view;
  copyStatus.textContent = '';
  reflectOutput();
}

function resetSource() {
  revision++;
  busy = false;
  if (source) URL.revokeObjectURL(source.url);
  source = null;
  resetOutput();
  sourcePreview.removeAttribute('src');
  byId('source-figure').hidden = true;
  reflectControls();
}

function selectInput(view) {
  if (inputMode === view) return;
  inputMode = view;
  byId('input-mode-file').setAttribute('aria-pressed', String(view === 'file'));
  byId('input-mode-code').setAttribute('aria-pressed', String(view === 'code'));
  byId('file-panel').hidden = view !== 'file';
  byId('code-panel').hidden = view !== 'code';
  resetSource();
  say();
}

function say(message = '', isError = false) {
  status.textContent = isError ? '' : message;
  error.textContent = isError ? message : '';
  error.hidden = !isError;
}

function reflectControls() {
  target.disabled = !source || busy;
  button.disabled = !source || busy;
  const format = target.value;
  const hasQuality = !!source && (format === 'jpg' || format === 'webp');
  byId('quality-row').hidden = !hasQuality;
  byId('quality-value').textContent = quality.value + '%';
  byId('svg-row').hidden = !source || format !== 'svg';
  mode.disabled = busy;
  quality.disabled = busy;
  byId('format-note').textContent = !source ? (inputMode === 'code' ? 'Carregue o código SVG para escolher um formato de saída.' : 'Escolha um arquivo para ver os formatos disponíveis.') :
    format === 'svg' && mode.value === 'vector' ? 'Gera formas SVG editáveis com cores simplificadas. Funciona melhor com ícones e ilustrações.' :
    format === 'svg' ? 'Mantém a imagem original dentro de um SVG. Os pixels não viram formas editáveis.' :
    format === 'jpg' ? 'JPEG não aceita transparência. As áreas transparentes recebem fundo branco.' :
    format === 'webp' ? 'A saída WebP preserva transparência quando o navegador oferece suporte.' : 'A saída PNG preserva transparência, sem compressão com perda.';
  button.textContent = busy ? 'Processando…' : 'Converter';
}

function resetOutput() {
  resultPreview.hidden = true;
  resultPreview.removeAttribute('src');
  download.hidden = true;
  download.removeAttribute('href');
  byId('empty').hidden = false;
  byId('result-meta').hidden = true;
  if (outputUrl) URL.revokeObjectURL(outputUrl);
  outputUrl = null;
  svgText = null;
  outputEditor.value = '';
  copyStatus.textContent = '';
  reflectOutput();
}

function fit(width, height, limit) {
  const ratio = Math.min(1, limit / Math.max(width, height));
  return [Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio))];
}

async function identify(file) {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const signature = [...bytes].map(n => n.toString(16).padStart(2, '0')).join('');
  if (signature.startsWith('89504e470d0a1a0a')) return 'png';
  if (signature.startsWith('ffd8ff')) return 'jpg';
  if (signature.startsWith('52494646') && signature.slice(16, 24) === '57454250') return 'webp';
  if (file.type === mime.svg || /\.svg$/i.test(file.name)) return 'svg';
  throw new Error('Formato não reconhecido. Escolha um arquivo SVG, PNG, JPEG ou WebP.');
}

function svgSize(root) {
  const view = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  const validView = view?.length === 4 && view.every(Number.isFinite) && view[2] > 0 && view[3] > 0;
  const factors = { in: 96, cm: 96 / 2.54, mm: 96 / 25.4, pt: 96 / 72, pc: 16, px: 1 };
  const length = attr => {
    const match = root.getAttribute(attr)?.trim().match(/^(\d+(?:\.\d*)?|\.\d+)(px|in|cm|mm|pt|pc)?$/i);
    return match ? Number(match[1]) * factors[(match[2] || 'px').toLowerCase()] : 0;
  };
  let w = length('width');
  let h = length('height');
  if (validView) {
    if (!w && !h) [w, h] = view.slice(2);
    else if (!w) w = h * (view[2] / view[3]);
    else if (!h) h = w * (view[3] / view[2]);
  }
  return [w || 300, h || 150];
}

async function prepareSvg(file) {
  const text = await file.text();
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('SVG com DTD ou entidades não é aceito.');
  const parser = new DOMParser();
  let doc = parser.parseFromString(text, 'image/svg+xml');
  if (doc.documentElement.nodeName === 'svg' && !doc.documentElement.namespaceURI &&
      !doc.documentElement.hasAttribute('xmlns')) {
    const xml = new XMLSerializer().serializeToString(doc.documentElement);
    doc = parser.parseFromString(xml.replace(/^<svg(?=[\s/>])/, '<svg xmlns="http://www.w3.org/2000/svg"'), 'image/svg+xml');
  }
  const root = doc.documentElement;
  if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg' || doc.querySelector('parsererror')) {
    throw new Error('O arquivo não contém um SVG válido.');
  }
  root.querySelectorAll('script, foreignObject').forEach(node => node.remove());
  for (const node of [root, ...root.querySelectorAll('*')]) {
    for (const attr of [...node.attributes]) {
      if (/^on/i.test(attr.localName) ||
          (attr.localName === 'href' && !/^(#|data:image\/(?:png|jpeg|webp);base64,)/i.test(attr.value.trim()))) {
        node.removeAttributeNode(attr);
      }
    }
  }
  const [w, h] = svgSize(root);
  if (![w, h].every(n => Number.isFinite(n) && n > 0)) throw new Error('Dimensões do SVG inválidas.');
  const [renderWidth, renderHeight] = fit(w, h, maxEdge);
  if (!root.hasAttribute('viewBox')) root.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  root.setAttribute('width', String(renderWidth));
  root.setAttribute('height', String(renderHeight));
  // Uploaded SVG is decoded only as an image. It is never inserted into the live DOM.
  return { blob: new Blob([new XMLSerializer().serializeToString(root)], {type: mime.svg}),
    width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) };
}

async function setSource(file) {
  if (!file) return;
  resetSource();
  const id = revision;
  say('Preparando a entrada…');
  busy = true;
  reflectControls();
  let url = null;
  try {
    if (file.size > maxBytes) throw new Error('O arquivo excede o limite de 20 MB.');
    const format = await identify(file);
    const prepared = format === 'svg' ? await prepareSvg(file) : {blob: file.slice(0, file.size, mime[format])};
    url = URL.createObjectURL(prepared.blob);
    const bitmap = new Image();
    bitmap.src = url;
    try { await bitmap.decode(); } catch { throw new Error('Não foi possível abrir esta imagem. O arquivo pode estar incompleto ou corrompido.'); }
    if (id !== revision) return;
    source = { file, format, url, bitmap, blob: prepared.blob,
      width: prepared.width || bitmap.naturalWidth, height: prepared.height || bitmap.naturalHeight };
    url = null;
    for (const option of target.options) option.disabled = option.value === format;
    target.value = { svg:'png', jpg:'png', png:'webp', webp:'png' }[format];
    sourcePreview.src = source.url;
    byId('source-meta').textContent = file.name + ' · ' + labels[format] + ' · ' + source.width + ' × ' + source.height + ' px';
    byId('source-figure').hidden = false;
    say(inputMode === 'code' ? 'Código SVG carregado. Escolha o formato de saída e converta.' : 'Arquivo pronto para converter.');
  } catch (e) {
    if (id === revision) say(e.message || 'Não foi possível abrir o arquivo.', true);
  } finally {
    if (url) URL.revokeObjectURL(url);
    if (id === revision) { busy = false; reflectControls(); }
  }
}

function surface(bitmap, width, height, opaque = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível preparar a imagem neste navegador.');
  if (opaque) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height); }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  return { canvas, ctx };
}

function exportCanvas(canvas, format, q) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob?.type === mime[format]) resolve(blob);
      else reject(new Error('Este navegador não exporta em ' + labels[format] + '. Tente outro formato ou navegador.'));
    }, mime[format], q);
  });
}

function asDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Não foi possível incorporar a imagem.'));
    reader.readAsDataURL(blob);
  });
}

function svgDocument(width, height, body) {
  return new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="' + width +
    '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' + body + '</svg>'], {type:mime.svg});
}

function vectorize(bitmap, originalWidth, originalHeight) {
  const [width, height] = fit(originalWidth, originalHeight, 384);
  const { ctx } = surface(bitmap, width, height);
  const data = ctx.getImageData(0, 0, width, height).data;
  const palette = new Map();
  let open = new Map();
  const tone = n => Math.round(n / 17);
  function keyAt(x, y) {
    const i = (y * width + x) * 4;
    if (data[i + 3] < 9) return '';
    return [tone(data[i]), tone(data[i + 1]), tone(data[i + 2]), tone(data[i + 3])].join(',');
  }
  function close(rect) {
    const path = 'M' + rect.x + ' ' + rect.y + 'h' + rect.w + 'v' + rect.h + 'h-' + rect.w + 'z';
    if (!palette.has(rect.color)) palette.set(rect.color, []);
    palette.get(rect.color).push(path);
  }
  for (let y = 0; y < height; y++) {
    const next = new Map();
    for (let start = 0; start < width;) {
      const color = keyAt(start, y);
      let end = start + 1;
      while (end < width && keyAt(end, y) === color) end++;
      if (color) {
        const run = start + ':' + (end - start) + ':' + color;
        const rect = open.get(run) || {x:start, y, w:end - start, h:0, color};
        rect.h++;
        next.set(run, rect);
        open.delete(run);
      }
      start = end;
    }
    open.forEach(close);
    open = next;
  }
  open.forEach(close);
  const paths = Array.from(palette, ([color, segments]) => {
    const [r, g, b, a] = color.split(',').map(Number);
    return '<path fill="#' + r.toString(16) + g.toString(16) + b.toString(16) +
      '"' + (a === 15 ? '' : ' fill-opacity="' + (a / 15).toFixed(3) + '"') +
      ' d="' + segments.join('') + '"/>';
  }).join('');
  return svgDocument(originalWidth, originalHeight, '<g transform="scale(' +
    (originalWidth / width) + ' ' + (originalHeight / height) + ')" shape-rendering="crispEdges">' + paths + '</g>');
}

function prettySize(bytes) {
  return bytes < 1024 ? bytes + ' B' : (bytes / 1024).toLocaleString('pt-BR', {maximumFractionDigits: 1}) + ' KB';
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!source || busy) return;
  const id = revision;
  const current = source;
  const format = target.value;
  if (format === current.format || !Object.hasOwn(mime, format)) return;
  resetOutput();
  busy = true;
  reflectControls();
  say('Convertendo imagem…');
  try {
    await new Promise(resolve => setTimeout(resolve, 0));
    if (revision !== id) return;
    let width = current.width;
    let height = current.height;
    let blob;
    if (format === 'svg') {
      blob = mode.value === 'embed'
        ? svgDocument(width, height, '<image width="' + width + '" height="' + height + '" href="' + await asDataUrl(current.blob) + '"/>')
        : vectorize(current.bitmap, width, height);
    } else {
      [width, height] = fit(width, height, maxEdge);
      const { canvas } = surface(current.bitmap, width, height, format === 'jpg');
      blob = await exportCanvas(canvas, format, Number(quality.value) / 100);
    }
    const generatedSvg = format === 'svg' ? await blob.text() : null;
    if (revision !== id) return;
    svgText = generatedSvg;
    outputUrl = URL.createObjectURL(blob);
    resultPreview.src = outputUrl;
    resultPreview.hidden = false;
    byId('empty').hidden = true;
    const name = current.file.name.replace(/\.[^.]+$/, '').trim() || 'imagem';
    download.href = outputUrl;
    download.download = name + '.' + format;
    download.textContent = 'Baixar ' + labels[format];
    download.hidden = false;
    byId('result-meta').textContent = labels[format] + ' · ' + width + ' × ' + height + ' px · ' + prettySize(blob.size);
    byId('result-meta').hidden = false;
    if (format !== 'svg') outputMode = 'preview';
    reflectOutput();
    say(format === 'svg' ? 'SVG gerado. Você pode ver, copiar ou baixar o código na saída.' : 'Conversão concluída. O arquivo está pronto para baixar.');
  } catch (e) {
    if (revision === id) say(e.message || 'Não foi possível converter esta imagem.', true);
  } finally {
    if (revision === id) { busy = false; reflectControls(); }
  }
});

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  setSource(file);
});
function loadCode() {
  const text = inputEditor.value.trim();
  if (!text) {
    resetSource();
    say('Cole o código SVG antes de carregar.', true);
    inputEditor.focus();
    return;
  }
  setSource(new File([text], 'codigo.svg', {type:mime.svg}));
}
byId('input-mode-file').addEventListener('click', () => selectInput('file'));
byId('input-mode-code').addEventListener('click', () => selectInput('code'));
byId('load-code').addEventListener('click', loadCode);
inputEditor.addEventListener('input', () => {
  if (source || busy) resetSource();
  say();
});
inputEditor.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    loadCode();
  }
});
byId('sample').addEventListener('click', () => {
  if (inputMode === 'code') inputEditor.value = sample;
  setSource(new File([sample], 'exemplo.svg', {type:mime.svg}));
});
byId('view-preview').addEventListener('click', () => selectOutput('preview'));
byId('view-code').addEventListener('click', () => selectOutput('code'));
copyButton.addEventListener('click', async () => {
  const text = svgText;
  if (text === null) return;
  try {
    await navigator.clipboard.writeText(text);
    if (svgText === text) copyStatus.textContent = 'Código SVG copiado.';
  } catch {
    if (svgText !== text) return;
    selectOutput('code');
    outputEditor.focus();
    outputEditor.select();
    copyStatus.textContent = 'Texto selecionado. Use Ctrl+C ou ⌘C para copiar.';
  }
});
for (const control of [target, mode]) control.addEventListener('change', () => { resetOutput(); say(); reflectControls(); });
quality.addEventListener('input', () => { resetOutput(); say(); reflectControls(); });
drop.addEventListener('dragover', event => { event.preventDefault(); drop.dataset.over = ''; });
drop.addEventListener('dragleave', () => { delete drop.dataset.over; });
drop.addEventListener('drop', event => {
  event.preventDefault();
  delete drop.dataset.over;
  setSource(event.dataTransfer.files[0]);
});
reflectControls();
