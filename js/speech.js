'use strict';
const VoiceCraftSpeech = (() => {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  let voices = [];
  let chunks = [];
  let currentIndex = 0;
  let isSpeaking = false;
  let isPaused = false;
  let activeUtterance = null;
  let wasStopped = false;
  let keepAliveTimer = null;
  let onState = () => {};
  let onChunk = () => {};
  let onProgress = () => {};

  function voiceId(voice) {
    return voice ? `${voice.name}::${voice.lang}` : '';
  }

  function findVoice(settings = {}) {
    const storedId = settings.voiceId || (settings.voiceName && settings.voiceLang ? `${settings.voiceName}::${settings.voiceLang}` : '');
    if (storedId) {
      const match = voices.find(v => voiceId(v) === storedId);
      if (match) return match;
    }
    if (settings.lang) {
      const lang = String(settings.lang).toLowerCase();
      const langOnly = lang.split('-')[0];
      return voices.find(v => v.lang.toLowerCase() === lang) || voices.find(v => v.lang.toLowerCase().startsWith(langOnly));
    }
    return null;
  }

  function loadVoices(callback) {
    if (!supported) {
      voices = [];
      callback?.(voices);
      onState({ state: 'error', message: 'Speech synthesis is not supported in this browser.' });
      return;
    }
    const update = () => {
      voices = window.speechSynthesis.getVoices();
      callback?.(voices);
    };
    window.speechSynthesis.onvoiceschanged = update;
    update();
    let attempts = 0;
    const id = setInterval(() => {
      update();
      if (voices.length || ++attempts > 20) clearInterval(id);
    }, 250);
  }

  function splitText(text) {
    const sentences = text.replace(/\s+/g, ' ').trim().match(/[^.!?।。！？]+[.!?।。！？]?/g) || [];
    const output = [];
    let buffer = '';
    for (const sentence of sentences) {
      if ((buffer + ' ' + sentence).trim().length > 240 && buffer) {
        output.push(buffer.trim());
        buffer = sentence;
      } else buffer = `${buffer} ${sentence}`.trim();
    }
    if (buffer) output.push(buffer.trim());
    return output.length ? output : [text.trim()];
  }

  function makeUtterance(text, settings) {
    const u = new SpeechSynthesisUtterance(text);
    const voice = findVoice(settings);
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    else u.lang = settings.lang || 'en-US';
    u.rate = Number(settings.rate || 1);
    u.pitch = Number(settings.pitch || 1);
    u.volume = Number(settings.volume ?? 1);
    return u;
  }

  function startKeepAlive() {
    stopKeepAlive();
    if (!supported) return;
    keepAliveTimer = setInterval(() => {
      if (!isSpeaking || isPaused) return;
      try {
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      } catch {}
    }, 10000);
  }

  function stopKeepAlive() {
    if (keepAliveTimer) clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }

  function speak(text, settings, startIndex = 0) {
    if (!supported) {
      onState({ state: 'error', message: 'Speech synthesis is not supported in this browser.' });
      return;
    }
    stop({ silent: true });
    wasStopped = false;
    chunks = splitText(text);
    currentIndex = startIndex;
    isSpeaking = true;
    isPaused = false;
    startKeepAlive();
    onState({ state: 'active', message: `Speaking chunk ${currentIndex + 1} of ${chunks.length}` });
    speakCurrent(settings);
  }

  function speakCurrent(settings) {
    if (wasStopped) return;
    if (!isSpeaking || currentIndex >= chunks.length) {
      complete();
      return;
    }
    const text = chunks[currentIndex];
    activeUtterance = makeUtterance(text, settings);
    onChunk({ text, index: currentIndex, total: chunks.length });
    onProgress(Math.round((currentIndex / chunks.length) * 100));
    activeUtterance.onend = () => {
      if (wasStopped) return;
      currentIndex += 1;
      onProgress(Math.round((currentIndex / chunks.length) * 100));
      setTimeout(() => speakCurrent(settings), 120);
    };
    activeUtterance.onerror = e => {
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      stopKeepAlive();
      isSpeaking = false;
      onState({ state: 'error', message: `Speech error: ${e.error}` });
    };
    window.speechSynthesis.speak(activeUtterance);
  }

  function pause() {
    if (!supported || !isSpeaking) return;
    window.speechSynthesis.pause();
    isPaused = true;
    onState({ state: 'warn', message: 'Paused' });
  }

  function resume() {
    if (!supported || !isSpeaking) return;
    window.speechSynthesis.resume();
    isPaused = false;
    onState({ state: 'active', message: `Resumed chunk ${currentIndex + 1} of ${chunks.length}` });
  }

  function stop(options = {}) {
    if (!supported) return;
    wasStopped = true;
    stopKeepAlive();
    window.speechSynthesis.cancel();
    isSpeaking = false;
    isPaused = false;
    activeUtterance = null;
    onProgress(0);
    if (!options.silent) onState({ state: 'ready', message: 'Stopped' });
  }

  function complete() {
    if (wasStopped) return;
    stopKeepAlive();
    isSpeaking = false;
    isPaused = false;
    activeUtterance = null;
    onProgress(100);
    onState({ state: 'ready', message: 'Done speaking' });
  }

  function googleTtsUrl(text, lang) {
    return `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text.slice(0, 200))}`;
  }

  return {
    isSupported: () => supported,
    loadVoices,
    voices: () => voices,
    voiceId,
    findVoice,
    splitText,
    speak,
    pause,
    resume,
    stop,
    googleTtsUrl,
    setCallbacks(callbacks) {
      onState = callbacks.onState || onState;
      onChunk = callbacks.onChunk || onChunk;
      onProgress = callbacks.onProgress || onProgress;
    },
    getState: () => ({ isSupported: supported, isSpeaking, isPaused, currentIndex, total: chunks.length })
  };
})();
