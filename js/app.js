'use strict';
const $ = id => document.getElementById(id);
const els = {
  text: $('textInput'), chars: $('charCounter'), words: $('wordCounter'), estimate: $('durationEstimate'),
  lang: $('languageSelect'), voice: $('voiceSelect'), voiceSearch: $('voiceSearch'),
  rate: $('rateSlider'), pitch: $('pitchSlider'), volume: $('volSlider'),
  rateVal: $('rateVal'), pitchVal: $('pitchVal'), volVal: $('volVal'),
  speak: $('speakBtn'), pause: $('pauseBtn'), resume: $('resumeBtn'), stop: $('stopBtn'), download: $('downloadBtn'),
  clear: $('clearBtn'), sample: $('sampleBtn'), theme: $('themeToggle'), install: $('installBtn'),
  statusDot: $('statusDot'), statusText: $('statusText'), progress: $('progressBar'),
  readingBox: $('readingBox'), readingText: $('readingText'), audioWrap: $('audioPlayerWrap'), audio: $('audioPlayer'),
  savePreset: $('savePresetBtn'), presetList: $('presetList'), resetSettings: $('resetSettingsBtn'),
  favoriteVoice: $('favoriteVoiceBtn'), favoriteList: $('favoriteList'), historyList: $('historyList'), clearHistory: $('clearHistoryBtn'),
  toast: $('toastContainer')
};
let deferredInstallPrompt = null;
let currentVoices = [];
let settings = migrateSettings(VC_STORE.get('settings', { lang:'en-US', voiceId:'', voiceName:'', voiceLang:'', rate:1, pitch:1, volume:1, theme:'dark' }));
let presets = VC_STORE.get('presets', []);
let favorites = VC_STORE.get('favorites', []);
let historyItems = VC_STORE.get('history', []);

function toast(message){
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = message;
  els.toast.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(18px)'; setTimeout(()=>t.remove(),250); }, 3200);
}
function setStatus(state, message){
  els.statusDot.className = `status-dot ${state}`;
  els.statusText.textContent = message;
}
function getSelectedVoice(){
  return currentVoices.find(v => VoiceCraftSpeech.voiceId(v) === els.voice.value) || null;
}
function migrateSettings(saved){
  if (!saved) return saved;
  return { ...saved, voiceId: saved.voiceId || '', voiceName: saved.voiceName || '', voiceLang: saved.voiceLang || '' };
}
function collectSettings(){
  const voice = getSelectedVoice();
  return {
    lang: els.lang.value,
    voiceId: voice ? VoiceCraftSpeech.voiceId(voice) : '',
    voiceName: voice ? voice.name : '',
    voiceLang: voice ? voice.lang : '',
    rate: els.rate.value,
    pitch: els.pitch.value,
    volume: els.volume.value,
    theme: document.documentElement.dataset.theme
  };
}
function saveSettings(){ settings = collectSettings(); VC_STORE.set('settings', settings); }
function applySettings(){
  document.documentElement.dataset.theme = settings.theme || 'dark';
  els.theme.textContent = settings.theme === 'light' ? '☀' : '☾';
  els.lang.value = settings.lang || 'en-US';
  els.rate.value = settings.rate || 1; els.pitch.value = settings.pitch || 1; els.volume.value = settings.volume ?? 1;
  syncSliderLabels();
}
function syncSliderLabels(){
  els.rateVal.textContent = `${Number(els.rate.value).toFixed(1)}×`;
  els.pitchVal.textContent = Number(els.pitch.value).toFixed(1);
  els.volVal.textContent = `${Math.round(Number(els.volume.value)*100)}%`;
  updateStats();
}
function updateStats(){
  const text = els.text.value.trim();
  const hasCjk = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(text);
  const words = text ? (hasCjk ? text.replace(/\s+/g, '').length : text.split(/\s+/).length) : 0;
  const unitsPerMinute = hasCjk ? 300 : 150;
  const seconds = Math.ceil((words / (unitsPerMinute * Number(els.rate.value))) * 60);
  els.chars.textContent = `${els.text.value.length} / 5000 chars`;
  els.words.textContent = hasCjk ? `${words} chars` : `${words} words`;
  els.estimate.textContent = seconds < 60 ? `${seconds} sec estimate` : `${Math.floor(seconds/60)}m ${seconds%60}s estimate`;
}
function filterVoices(){
  if (!VoiceCraftSpeech.isSupported()) {
    els.voice.innerHTML = '<option value="">Speech not supported</option>';
    [els.speak, els.pause, els.resume, els.stop, els.download, els.savePreset, els.favoriteVoice].forEach(el => { el.disabled = true; });
    setStatus('error', 'Speech synthesis is not supported in this browser. Try Chrome, Edge, or Safari.');
    return;
  }
  const q = els.voiceSearch.value.toLowerCase();
  const lang = els.lang.value.toLowerCase();
  const langOnly = lang.split('-')[0];
  let list = currentVoices.filter(v => {
    const vl = v.lang.toLowerCase();
    const langMatch = vl === lang || vl.startsWith(langOnly);
    const searchMatch = !q || `${v.name} ${v.lang}`.toLowerCase().includes(q);
    return langMatch && searchMatch;
  });
  if (!list.length) list = currentVoices.filter(v => !q || `${v.name} ${v.lang}`.toLowerCase().includes(q));
  els.voice.innerHTML = '';
  if (!list.length) {
    els.voice.innerHTML = '<option value="">No voices found</option>';
    setStatus('warn', 'No voices found. Try Chrome or Edge.');
    return;
  }
  list.forEach(v => {
    const opt = document.createElement('option');
    opt.value = VoiceCraftSpeech.voiceId(v);
    opt.textContent = `${v.name} (${v.lang})${v.localService ? ' · local' : ''}`;
    els.voice.appendChild(opt);
  });
  const selectedId = settings.voiceId || (settings.voiceName && settings.voiceLang ? `${settings.voiceName}::${settings.voiceLang}` : '');
  const fallbackVoice = VoiceCraftSpeech.findVoice(settings);
  if (selectedId && [...els.voice.options].some(o => o.value === selectedId)) els.voice.value = selectedId;
  else if (fallbackVoice && [...els.voice.options].some(o => o.value === VoiceCraftSpeech.voiceId(fallbackVoice))) els.voice.value = VoiceCraftSpeech.voiceId(fallbackVoice);
  setStatus('ready', `${list.length} voice(s) available`);
}
function updateButtons(){
  const state = VoiceCraftSpeech.getState();
  if (!state.isSupported) {
    [els.speak, els.pause, els.resume, els.stop, els.download, els.savePreset, els.favoriteVoice].forEach(el => { el.disabled = true; });
    return;
  }
  els.speak.disabled = state.isSpeaking && !state.isPaused;
  els.pause.disabled = !state.isSpeaking || state.isPaused;
  els.resume.disabled = !state.isSpeaking || !state.isPaused;
  els.stop.disabled = !state.isSpeaking;
}
function renderReading({ text, index, total }){
  els.readingBox.hidden = false;
  els.readingText.innerHTML = `<mark>Chunk ${index + 1}/${total}</mark> ${escapeHtml(text)}`;
}
function escapeHtml(str){ return str.replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }
function addHistory(text){
  const trimmed = text.trim(); if (!trimmed) return;
  historyItems = [{ text: trimmed, date: new Date().toLocaleString() }, ...historyItems.filter(h => h.text !== trimmed)].slice(0,8);
  VC_STORE.set('history', historyItems); renderHistory();
}
function renderHistory(){
  renderList(els.historyList, historyItems, item => `<strong>${escapeHtml(item.text.slice(0,55))}${item.text.length>55?'...':''}</strong><small>${item.date}</small>`, item => { els.text.value = item.text; updateStats(); toast('Loaded from history'); });
}
function renderPresets(){
  renderList(els.presetList, presets, item => `<strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.lang)} · rate ${item.rate} · pitch ${item.pitch}</small>`, item => {
    settings = { ...item, theme: document.documentElement.dataset.theme };
    applySettings(); filterVoices(); saveSettings(); toast('Preset applied');
  });
}
function renderFavorites(){
  renderList(els.favoriteList, favorites, item => `<strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.lang)}</small>`, item => {
    els.lang.value = item.lang; filterVoices();
    const id = item.voiceId || `${item.name}::${item.lang}`;
    if ([...els.voice.options].some(o => o.value === id)) els.voice.value = id;
    saveSettings(); toast('Favorite voice selected');
  });
}
function renderList(container, items, htmlFn, clickFn){
  container.innerHTML = '';
  container.classList.toggle('empty', !items.length);
  if (!items.length) { container.textContent = container === els.historyList ? 'No recent text yet.' : container === els.favoriteList ? 'No favorite voices yet.' : 'No presets yet.'; return; }
  items.forEach(item => {
    const div = document.createElement('button');
    div.type = 'button'; div.className = 'list-item'; div.innerHTML = htmlFn(item);
    div.addEventListener('click', () => clickFn(item));
    container.appendChild(div);
  });
}
function externalPreview(){
  const text = els.text.value.trim();
  if (!text) return toast('Enter text first.');
  if (text.length > 200) {
    toast('External preview works best for 200 characters or less. Split long text first.');
    setStatus('warn', 'External preview is limited to short text.');
    return;
  }
  const url = VoiceCraftSpeech.googleTtsUrl(text, els.lang.value);
  els.audioWrap.hidden = false;
  els.audio.src = url;
  window.open(url, '_blank', 'noopener');
  setStatus('ready', 'Opened external short preview.');
}
function registerPwa(){
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(()=>{});
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstallPrompt = e; els.install.hidden = false; });
}
function bindEvents(){
  [els.rate, els.pitch, els.volume].forEach(el => el.addEventListener('input', () => { syncSliderLabels(); saveSettings(); }));
  els.lang.addEventListener('change', () => { settings = { ...settings, lang: els.lang.value }; filterVoices(); saveSettings(); });
  els.voice.addEventListener('change', saveSettings);
  els.voiceSearch.addEventListener('input', filterVoices);
  els.text.addEventListener('input', updateStats);
  els.text.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); startSpeaking(); }});
  els.speak.addEventListener('click', startSpeaking);
  els.pause.addEventListener('click', () => { VoiceCraftSpeech.pause(); updateButtons(); });
  els.resume.addEventListener('click', () => { VoiceCraftSpeech.resume(); updateButtons(); });
  els.stop.addEventListener('click', () => { VoiceCraftSpeech.stop(); updateButtons(); });
  els.clear.addEventListener('click', () => { els.text.value=''; updateStats(); els.readingBox.hidden=true; });
  els.sample.addEventListener('click', () => { els.text.value = 'Welcome to VoiceCraft v3. This upgraded studio adds a premium 3D glass interface, chunked speech playback, pause and resume, saved presets, favorite voices, local history, theme switching, and PWA support.'; updateStats(); location.hash = '#workspace'; });
  els.download.addEventListener('click', externalPreview);
  els.theme.addEventListener('click', () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; els.theme.textContent = t === 'light' ? '☀' : '☾'; saveSettings(); });
  els.savePreset.addEventListener('click', () => { const voice = getSelectedVoice(); const name = voice ? voice.name : 'Default voice'; presets = [{ ...collectSettings(), name }, ...presets].slice(0,6); VC_STORE.set('presets', presets); renderPresets(); toast('Preset saved'); });
  els.favoriteVoice.addEventListener('click', () => { const voice = getSelectedVoice(); if (!voice) return toast('Select a voice first.'); const voiceId = VoiceCraftSpeech.voiceId(voice); favorites = [{ name:voice.name, lang:voice.lang, voiceId }, ...favorites.filter(f => (f.voiceId || `${f.name}::${f.lang}`) !== voiceId)].slice(0,8); VC_STORE.set('favorites', favorites); renderFavorites(); toast('Voice added to favorites'); });
  els.resetSettings.addEventListener('click', () => { VC_STORE.remove('settings'); location.reload(); });
  els.clearHistory.addEventListener('click', () => { historyItems=[]; VC_STORE.set('history', historyItems); renderHistory(); });
  els.install.addEventListener('click', async () => { if (deferredInstallPrompt) { deferredInstallPrompt.prompt(); deferredInstallPrompt = null; els.install.hidden = true; }});
}
function startSpeaking(){
  const text = els.text.value.trim();
  if (!text) return toast('Please enter text first.');
  const s = collectSettings(); saveSettings(); addHistory(text); updateButtons();
  VoiceCraftSpeech.speak(text, s);
  updateButtons();
}
function init(){
  applySettings(); bindEvents(); renderHistory(); renderPresets(); renderFavorites(); registerPwa(); updateStats();
  VoiceCraftSpeech.setCallbacks({
    onState: ({state,message}) => { setStatus(state,message); updateButtons(); },
    onChunk: renderReading,
    onProgress: p => { els.progress.style.width = `${p}%`; }
  });
  VoiceCraftSpeech.loadVoices(v => { currentVoices = v; filterVoices(); });
}
init();
