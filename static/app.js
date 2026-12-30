'use strict';

// VibraVision AI Accessibility Companion
const input = document.getElementById('imageInput');
const analyzeBtn = document.getElementById('analyzeBtn');
const previewWrap = document.getElementById('previewWrap');
const preview = document.getElementById('preview');
const fileName = document.getElementById('fileName');
const statusEl = document.getElementById('status');
const results = document.getElementById('results');
const summary = document.getElementById('summary');
const caution = document.getElementById('caution');
const componentsEl = document.getElementById('components');
const chatLog = document.getElementById('chatLog');
const chatForm = document.getElementById('chatForm');
const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');
const voiceBtn = document.getElementById('voiceBtn');
const stopVoiceBtn = document.getElementById('stopVoiceBtn');
const voiceStatus = document.getElementById('voiceStatus');
const readAllBtn = document.getElementById('readAllBtn');
const nextComponentBtn = document.getElementById('nextComponentBtn');

let diagramData = null;
let conversation = [];
let recognition = null;
let isListening = false;
let recognitionStarting = false;
let voiceModeActive = false;
let pendingAction = null;
let currentComponentIndex = -1;
let lastSpokenText = '';
let currentObjectUrl = null;
let assistantRequestInProgress = false;

function startListening() {
  if (!voiceModeActive || !recognition || isListening || recognitionStarting) return;

  try {
    recognitionStarting = true;
    recognition.start();
  } catch (error) {
    recognitionStarting = false;
    voiceStatus.textContent = 'Automatic listening could not start. Use the voice button as a backup.';
  }
}

function say(text) {
  lastSpokenText = text;

  if (!('speechSynthesis' in window)) {
    voiceStatus.textContent = 'Speech is unavailable.';
    return;
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.volume = 1;
  utterance.rate = 0.92;
  utterance.lang = 'en-GB';

  utterance.onstart = () => {
    voiceStatus.textContent = 'Speaking...';
  };

utterance.onend = () => {
  if (voiceModeActive) {
    voiceStatus.textContent = 'Finished speaking. Trying to listen...';

    setTimeout(() => {
      startListening();
    }, 500);
  }
};

  utterance.onerror = (event) => {
    voiceStatus.textContent = 'Speech error: ' + event.error;
  };

  window.speechSynthesis.speak(utterance);
}

function addMessage(role, text) {
  const p = document.createElement('p');
  p.className = `chat-message ${role === 'user' ? 'user-message' : 'assistant-message'}`;
  const label = document.createElement('strong');
  label.textContent = role === 'user' ? 'You: ' : 'VibraVision: ';
  p.append(label, document.createTextNode(text));
  chatLog.appendChild(p);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function setBusy(busy) {
  sendBtn.disabled = busy;
  chatInput.disabled = busy;
  sendBtn.textContent = busy ? 'Thinking…' : 'Send message';
}

function currentDiagramContext() {
  if (!diagramData) return null;
  return {
    diagram_summary: diagramData.diagram_summary || '',
    components: (diagramData.components || []).slice(0, 8)
  };
}

 async function askAssistant(userText) {
  const clean = userText.trim();
  if (!clean || assistantRequestInProgress) return;

  assistantRequestInProgress = true;
  addMessage('user', clean);
  conversation.push({ role: 'user', content: clean });
  conversation = conversation.slice(-10);
  setBusy(true);
  voiceStatus.textContent = 'VibraVision is preparing a response.';

  try {
    const response = await fetch('/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: conversation,
        diagram: currentDiagramContext()
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'The assistant could not respond.');

    const reply = String(data.reply || 'Sorry, I could not prepare an answer.');
    conversation.push({ role: 'assistant', content: reply });
    conversation = conversation.slice(-10);
    addMessage('assistant', reply);
    voiceStatus.textContent = 'Response ready.';
    say(reply);

  } catch (error) {
    const message = error.message || 'Something went wrong. Please try again.';
    addMessage('assistant', message);
    voiceStatus.textContent = message;
    say(message);

  } finally {
    assistantRequestInProgress = false;
    setBusy(false);
    chatInput.focus();
  }
}

chatForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = chatInput.value.trim();
  if (!text || sendBtn.disabled) return;
  chatInput.value = '';
  handleUserIntent(text);
});

chatInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

function handleUserIntent(text) {
  const command = text.toLowerCase().trim();

  if (/^(stop speaking|be quiet|stop audio)$/.test(command)) {
    window.speechSynthesis?.cancel();
    addMessage('user', text);
    voiceStatus.textContent = 'Speech stopped.';
    return;
  }
  if (/^(repeat|repeat that|say that again)$/.test(command)) {
    addMessage('user', text);
    if (lastSpokenText) say(lastSpokenText);
    else say('There is nothing to repeat yet.');
    return;
  }
  if (pendingAction === 'confirm-analysis' && /^(yes|yes please|go ahead|analyse|analyze|start|confirm)$/.test(command)) {
    addMessage('user', text);
    pendingAction = null;
    runAnalysis();
    return;
  }
  if (pendingAction === 'confirm-analysis' && /^(no|not now|cancel)$/.test(command)) {
    addMessage('user', text);
    pendingAction = null;
    const reply = 'No problem. Your selected image is still ready. You can ask me something or tell me when you want to analyse it.';
    addMessage('assistant', reply);
    say(reply);
    return;
  }
 if (
  /\b(upload|choose|select|open|pick)\b/.test(command) &&
  (
    /\b(diagram|image|picture|file|photo)\b/.test(command) ||
    /\bi want to upload\b/.test(command) ||
    /\bupload\b/.test(command)
  )
) {
  addMessage('user', text);

  voiceStatus.textContent = 'Opening the upload control...';

  try {
    input.focus();
    input.showPicker();
    addMessage('assistant', 'Please choose your diagram.');
    say('Please choose your diagram.');
  } catch (error) {
    const reply = 'I heard you want to upload a diagram. Please activate the Choose an image button to open the file picker.';
    addMessage('assistant', reply);
    say(reply);
  }

  return;
}
  if (/\b(analy[sz]e|analyse)\b/.test(command) && /\b(diagram|image|this|it|now)\b/.test(command)) {
    addMessage('user', text);
    if (!input.files || !input.files.length) {
      const reply = 'I do not see an image selected yet. Please use Choose an image first. I can guide you through it.';
      addMessage('assistant', reply);
      say(reply);
      return;
    }
    pendingAction = 'confirm-analysis';
    const reply = 'Your image is selected. Would you like me to analyse it now? Say yes to begin, or no to wait.';
    addMessage('assistant', reply);
    say(reply);
    return;
  }
  if (/\bread all components\b/.test(command)) {
    addMessage('user', text);
    readAllComponents();
    return;
  }
  if (/\b(next component|next one|move on)\b/.test(command)) {
    addMessage('user', text);
    moveToNextComponent();
    return;
  }
  if (/\b(previous component|last component|go back)\b/.test(command)) {
    addMessage('user', text);
    moveToPreviousComponent();
    return;
  }
  if (/\b(help|what can you do|what can i say)\b/.test(command)) {
    addMessage('user', text);
    const reply = 'I can guide you to choose a diagram, analyse a selected image after you confirm, explain the identified components, answer questions about the analysed diagram, read the component list, and repeat spoken information. You can type or speak. You can also use the labelled buttons and your device screen reader.';
    addMessage('assistant', reply);
    say(reply);
    return;
  }

  askAssistant(text);
}

// Upload and preview
input.addEventListener('change', () => {
  const file = input.files && input.files[0];
  results.hidden = true;
  diagramData = null;
  currentComponentIndex = -1;
  if (!file) {
    analyzeBtn.disabled = true;
    previewWrap.hidden = true;
    statusEl.textContent = 'No image selected.';
    return;
  }
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(file.type)) {
    input.value = '';
    analyzeBtn.disabled = true;
    previewWrap.hidden = true;
    statusEl.textContent = 'Please choose a PNG, JPG or WEBP image.';
    say('Please choose a PNG, JPG or WEBP image.');
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    input.value = '';
    analyzeBtn.disabled = true;
    previewWrap.hidden = true;
    statusEl.textContent = 'That image is larger than 8 megabytes. Please choose a smaller image.';
    say('That image is too large. Please choose an image under 8 megabytes.');
    return;
  }
  if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
  currentObjectUrl = URL.createObjectURL(file);
  preview.src = currentObjectUrl;
  fileName.textContent = `Selected file: ${file.name}`;
  previewWrap.hidden = false;
  analyzeBtn.disabled = false;
  statusEl.textContent = 'Image selected and ready for analysis.';
  const reply = `I can see that you selected ${file.name}. Would you like me to analyse this diagram now? You can say analyse this diagram, or activate the Analyse diagram button.`;
  addMessage('assistant', reply);
  say(reply);
});

analyzeBtn.addEventListener('click', () => {
  if (!input.files || !input.files.length) {
    say('Please choose an image first.');
    return;
  }
  pendingAction = 'confirm-analysis';
  const reply = 'Would you like me to analyse the selected diagram now?';
  addMessage('assistant', reply);
  say(reply);
});

async function runAnalysis() {
  const file = input.files && input.files[0];
  if (!file) {
    say('Please choose an image first.');
    return;
  }
  analyzeBtn.disabled = true;
  statusEl.textContent = 'Analysing the diagram. Please wait.';
  voiceStatus.textContent = 'Diagram analysis in progress.';
  say('Starting diagram analysis. Please wait.');
  const formData = new FormData();
  formData.append('image', file);
  try {
    const response = await fetch('/api/analyze', { method: 'POST', body: formData });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Analysis failed.');
    diagramData = data;
    renderDiagram(data);
    results.hidden = false;
    statusEl.textContent = 'Analysis complete. You can ask the companion questions about this diagram.';
    voiceStatus.textContent = 'Analysis complete.';
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const names = (data.components || []).map((item, index) => `${index + 1}: ${item.name}`).join('; ');
    const reply = `Analysis is complete. ${data.diagram_summary || 'I have analysed the diagram.'} I identified ${(data.components || []).length} components${names ? ': ' + names : ''}. What would you like to explore first?`;
    addMessage('assistant', reply);
    say(reply);
  } catch (error) {
    statusEl.textContent = error.message || 'Something went wrong during analysis.';
    voiceStatus.textContent = statusEl.textContent;
    say(statusEl.textContent);
  } finally {
    analyzeBtn.disabled = false;
  }
}

function renderDiagram(data) {
  summary.textContent = data.diagram_summary || 'Diagram analysed.';
  caution.textContent = data.caution || '';
  componentsEl.replaceChildren();
  (data.components || []).forEach((component, index) => {
    const card = document.createElement('article');
    card.className = 'component';
    card.id = `component-${index}`;
    card.setAttribute('aria-label', `Component ${index + 1}: ${component.name || 'Unnamed component'}`);
    const heading = document.createElement('h3');
    heading.textContent = `${index + 1}. ${component.name || 'Component'}`;
    const position = document.createElement('p');
    position.textContent = `Position: ${component.position || 'not clearly identified'}`;
    const explanation = document.createElement('p');
    explanation.textContent = component.function || 'No explanation provided.';
    const actions = document.createElement('div');
    actions.className = 'button-row';
    const speakButton = document.createElement('button');
    speakButton.type = 'button';
    speakButton.className = 'secondary';
    speakButton.textContent = 'Hear explanation';
    speakButton.setAttribute('aria-label', `Hear explanation of ${component.name || 'component'}`);
    speakButton.addEventListener('click', () => {
      currentComponentIndex = index;
      say(`${component.name}. ${position.textContent}. ${explanation.textContent}`);
    });
    const vibrateButton = document.createElement('button');
    vibrateButton.type = 'button';
    vibrateButton.className = 'secondary';
    vibrateButton.textContent = 'Feel vibration cue';
    vibrateButton.addEventListener('click', () => buzz(component.haptic));
    actions.append(speakButton, vibrateButton);
    card.append(heading, position, explanation, actions);
    componentsEl.append(card);
  });
}

function readAllComponents() {
  const cards = Array.from(document.querySelectorAll('.component'));
  if (!cards.length) {
    const reply = 'Please choose and analyse a diagram first. I can guide you through uploading one.';
    addMessage('assistant', reply);
    say(reply);
    return;
  }
  currentComponentIndex = 0;
  const descriptions = cards.map(card => card.innerText.replace(/\n/g, '. '));
  say(descriptions.join('. Next component. '));
}

function moveToNextComponent() {
  const cards = Array.from(document.querySelectorAll('.component'));
  if (!cards.length) return say('Please analyse a diagram first.');
  currentComponentIndex = (currentComponentIndex + 1) % cards.length;
  const card = cards[currentComponentIndex];
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  say(card.innerText.replace(/\n/g, '. '));
}

function moveToPreviousComponent() {
  const cards = Array.from(document.querySelectorAll('.component'));
  if (!cards.length) return say('Please analyse a diagram first.');
  currentComponentIndex = currentComponentIndex <= 0 ? cards.length - 1 : currentComponentIndex - 1;
  const card = cards[currentComponentIndex];
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  say(card.innerText.replace(/\n/g, '. '));
}

readAllBtn.addEventListener('click', readAllComponents);
nextComponentBtn.addEventListener('click', moveToNextComponent);

function buzz(pattern) {
  if (!('vibrate' in navigator)) {
    statusEl.textContent = 'Vibration is not supported in this browser. Spoken explanations and controls are still available.';
    return;
  }
  const patterns = { short: [120], double: [100, 100, 100], long: [350], pulse: [80, 80, 220, 80, 80] };
  navigator.vibrate(patterns[pattern] || patterns.short);
  statusEl.textContent = `Supplementary vibration cue: ${pattern || 'short'}.`;
}

// Automatic voice recognition
const SpeechRecognitionAPI =
  window.SpeechRecognition || window.webkitSpeechRecognition;

if (!SpeechRecognitionAPI) {
  voiceStatus.textContent = 'Voice recognition is unavailable in this browser.';
  voiceBtn.disabled = true;
} else {
  recognition = new SpeechRecognitionAPI();
  recognition.lang = 'en-IN';
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onstart = () => {
    recognitionStarting = false;
    isListening = true;
    voiceStatus.textContent = 'Listening. Speak naturally.';
    voiceBtn.textContent = 'Listening…';
  };

  recognition.onresult = (event) => {
  const result = event.results[event.results.length - 1];

  if (!result || !result.isFinal) return;

  const transcript = result[0].transcript.trim();

  voiceStatus.textContent = transcript
    ? `I heard: ${transcript}`
    : 'I could not understand that. Please try again.';

  if (transcript) {
    handleUserIntent(transcript);
  }
};

  recognition.onerror = (event) => {
    recognitionStarting = false;

    if (event.error === 'not-allowed') {
      voiceModeActive = false;
      voiceStatus.textContent = 'Microphone permission blocked. Please allow microphone access in Chrome.';
    } else {
      voiceStatus.textContent = `Voice recognition issue: ${event.error}.`;
    }
  };

 recognition.onend = () => {
  isListening = false;
  recognitionStarting = false;
  voiceBtn.textContent = 'Start voice conversation';

  if (voiceModeActive && !assistantRequestInProgress) {
    setTimeout(() => {
      startListening();
    }, 500);
  }
};

  voiceBtn.addEventListener('click', () => {
  voiceModeActive = true;

  if (!recognition) {
    voiceStatus.textContent = 'Voice recognition is unavailable.';
    return;
  }

  try {
    if (isListening || recognitionStarting) {
      voiceStatus.textContent = 'Already listening. Please speak.';
      return;
    }

    recognition.start();
  } catch (error) {
    voiceStatus.textContent = 'Could not start microphone: ' + error.message;
    console.error('Microphone error:', error);
  }
});

  stopVoiceBtn.addEventListener('click', () => {
    voiceModeActive = false;

    if (isListening) recognition.stop();

    window.speechSynthesis?.cancel();

    if ('vibrate' in navigator) navigator.vibrate(0);

    voiceStatus.textContent = 'Voice conversation stopped.';
  });
}

// Welcome message and automatic voice conversation
function playWelcome() {
  voiceModeActive = true;

  const welcome =
    'Welcome to VibraVision! I am your accessibility companion. How can I help you today?';

  say(welcome);
}

if (document.readyState === 'complete') {
  playWelcome();
} else {
  window.addEventListener('load', playWelcome, { once: true });
}