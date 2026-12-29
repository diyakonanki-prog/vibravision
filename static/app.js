
// ==========================================
// VIBRAVISION - COMPLETE FRONTEND SCRIPT
// ==========================================

// IMAGE UPLOAD ELEMENTS
const input = document.getElementById('imageInput');
const btn = document.getElementById('analyzeBtn');
const previewWrap = document.getElementById('previewWrap');
const preview = document.getElementById('preview');
const fileName = document.getElementById('fileName');
const statusEl = document.getElementById('status');

const results = document.getElementById('results');
const summary = document.getElementById('summary');
const caution = document.getElementById('caution');
const components = document.getElementById('components');

// VOICE ELEMENTS
const voiceBtn = document.getElementById('voiceBtn');
const stopVoiceBtn = document.getElementById('stopVoiceBtn');
const voiceStatus = document.getElementById('voiceStatus');

window.lastSpokenText = '';


// ==========================================
// IMAGE UPLOAD
// ==========================================

input.addEventListener('change', () => {
  const f = input.files[0];

  results.hidden = true;

  if (!f) {
    btn.disabled = true;
    previewWrap.hidden = true;
    return;
  }

  if (!f.type.startsWith('image/')) {
    statusEl.textContent = 'Please choose an image file.';
    btn.disabled = true;
    return;
  }

  preview.src = URL.createObjectURL(f);
  fileName.textContent = f.name;

  previewWrap.hidden = false;
  btn.disabled = false;

  statusEl.textContent =
    'Image ready. Activate Analyze diagram.';
});


// ==========================================
// GEMINI DIAGRAM ANALYSIS
// ==========================================

btn.addEventListener('click', async () => {
  const f = input.files[0];

  if (!f) return;

  btn.disabled = true;

  statusEl.textContent =
    'Analyzing image. Please wait…';

  const form = new FormData();
  form.append('image', f);

  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      body: form
    });

    const data = await res.json();

    if (!res.ok) {
      throw Error(data.error || 'Analysis failed.');
    }

    render(data);

    results.hidden = false;

    statusEl.textContent =
      'Analysis complete. Select a component to explore.';

    results.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

    say('Diagram analysis complete. You can now explore its components using voice commands.');

  } catch (e) {
    statusEl.textContent =
      e.message || 'Something went wrong.';

  } finally {
    btn.disabled = false;
  }
});


// ==========================================
// DISPLAY COMPONENTS
// ==========================================

function render(data) {
  summary.textContent =
    data.diagram_summary || 'Diagram analyzed.';

  caution.textContent = data.caution || '';

  components.replaceChildren();

  (data.components || []).forEach((c, i) => {

    const card = document.createElement('article');
    card.className = 'component';

    const h = document.createElement('h3');
    h.textContent =
      `${i + 1}. ${c.name || 'Component'}`;

    const p = document.createElement('p');
    p.textContent =
      'Position: ' +
      (c.position || 'not clearly identified');

    const d = document.createElement('p');
    d.textContent =
      c.function || 'No explanation provided.';

    const actions = document.createElement('div');
    actions.className = 'actions';

    const speak = document.createElement('button');
    speak.className = 'secondary';
    speak.textContent = 'Hear explanation';

    speak.addEventListener('click', () => {
      say(`${c.name}. ${p.textContent}. ${d.textContent}`);
    });

    const vibrate = document.createElement('button');
    vibrate.className = 'secondary';
    vibrate.textContent = 'Feel vibration';

    vibrate.addEventListener('click', () => {
      buzz(c.haptic);
    });

    actions.append(speak, vibrate);

    card.append(h, p, d, actions);

    components.append(card);
  });
}


// ==========================================
// TEXT TO SPEECH
// ==========================================

function say(text) {
  window.lastSpokenText = text;

  if (!('speechSynthesis' in window)) {
    statusEl.textContent =
      'Text-to-speech is not supported here.';
    return;
  }

  speechSynthesis.cancel();

  const u = new SpeechSynthesisUtterance(text);

  u.rate = 0.9;

  speechSynthesis.speak(u);
}


// ==========================================
// HAPTIC FEEDBACK
// ==========================================

function buzz(pattern) {

  if (!('vibrate' in navigator)) {
    statusEl.textContent =
      'Vibration is unsupported here. Try Android Chrome.';
    return;
  }

  const patterns = {
    short: [120],
    double: [100, 100, 100],
    long: [350],
    pulse: [80, 80, 220, 80, 80]
  };

  navigator.vibrate(
    patterns[pattern] || patterns.short
  );

  statusEl.textContent =
    `Vibration cue: ${pattern || 'short'}.`;
}


// ==========================================
// VOICE RECOGNITION
// ==========================================

const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

let recognition = null;
let isListening = false;

if (!SpeechRecognition) {

  voiceStatus.textContent =
    'Voice recognition is not supported in this browser. Try Chrome.';

  voiceBtn.disabled = true;

} else {

  recognition = new SpeechRecognition();

  recognition.lang = 'en-IN';
  recognition.continuous = true;
  recognition.interimResults = false;

  recognition.onstart = () => {
    isListening = true;

    voiceStatus.textContent =
      'Listening. Speak a command.';

    voiceBtn.textContent = 'Listening...';
  };

  recognition.onresult = (event) => {

    const result =
      event.results[event.results.length - 1][0].transcript;

    const command = result.toLowerCase().trim();

    voiceStatus.textContent =
      'Heard: ' + command;

    handleVoiceCommand(command);
  };

  recognition.onerror = (event) => {

    voiceStatus.textContent =
      'Voice recognition error: ' + event.error;
  };

  recognition.onend = () => {

    isListening = false;

    voiceBtn.textContent =
      'Start voice navigation';
  };

  voiceBtn.addEventListener('click', () => {

    if (!isListening) {
      try {
        recognition.start();

      } catch (error) {
        voiceStatus.textContent =
          'Could not start listening. Please try again.';
      }
    }
  });

  stopVoiceBtn.addEventListener('click', () => {

    if (recognition && isListening) {
      recognition.stop();
    }

    speechSynthesis.cancel();

    voiceStatus.textContent =
      'Voice navigation stopped.';
  });
}


// ==========================================
// VOICE COMMANDS
// ==========================================

function handleVoiceCommand(command) {

  // STOP SPEAKING
  if (
    command.includes('stop speaking') ||
    command.includes('be quiet') ||
    command === 'stop'
  ) {
    speechSynthesis.cancel();

    voiceStatus.textContent =
      'Speech stopped.';

    return;
  }


  // WELCOME
  if (
    command.includes('hello') ||
    command.includes('hi vibravision')
  ) {
    say(
      'Welcome to VibraVision. You can upload a diagram or ask me to generate one. Say help to hear available commands.'
    );

    return;
  }


  // HELP
  if (
    command.includes('help') ||
    command.includes('what can i say')
  ) {
    say('Starting diagram analysis.');
btn.click();
    return;
  }


  // REPEAT
  if (command.includes('repeat')) {

    if (window.lastSpokenText) {
      say(window.lastSpokenText);

    } else {
      say('There is nothing to repeat yet.');
    }

    return;
  }


  // UPLOAD
  if (command.includes('upload')) {

    say(
      'Please choose an image using the upload button. Then activate the analyse diagram button.'
    );

    input.click();

    return;
  }


  // GENERATE IMAGE
  if (command.includes('generate')) {

  let topic = command
    .replace(/^.*?\bgenerate\b/, '')
    .replace(/^(a|an|the)\s+/i, '')
    .trim();

  if (!topic) {
    say('Please say the complete topic. For example, generate a labelled plant cell diagram.');
    return;
  }

  generateDiagram(topic);
  return;
}

  // ANALYSE
  if (
    command.includes('analyse') ||
    command.includes('analyze')
  ) {

    if (!input.files.length) {

      say('Please upload an image first.');

    } else {

      say('You can now activate the analyse diagram button.');
    }

    return;
  }


  // READ ALL COMPONENTS
  if (command.includes('read all')) {

    const cards =
      document.querySelectorAll('.component');

    if (!cards.length) {

      say('Please analyse a diagram first.');

      return;
    }

    const descriptions =
      Array.from(cards).map(card => card.innerText);

    say(descriptions.join('. '));

    return;
  }


  // UNKNOWN COMMAND
  voiceStatus.textContent =
    'Command not recognised. Say help to hear available commands.';

  say(
    'Sorry, I did not recognise that command. Say help for instructions.'
  );
}
// ==========================================
// AI IMAGE GENERATION
// ==========================================

async function generateDiagram(topic) {

  voiceStatus.textContent = 'Generating your diagram...';
  statusEl.textContent = 'AI is creating your diagram. Please wait...';

  try {

    const response = await fetch('/api/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ topic: topic })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Image generation failed.');
    }

    if (!data.image) {
      throw new Error('No image was returned.');
    }

    // Convert generated image into a file
    const imageResponse = await fetch(data.image);
    const blob = await imageResponse.blob();

    const generatedFile = new File(
      [blob],
      'generated-diagram.png',
      { type: blob.type || 'image/png' }
    );

    // Put generated image into the existing upload input
    const transfer = new DataTransfer();
    transfer.items.add(generatedFile);
    input.files = transfer.files;

    // Display generated image
    preview.src = data.image;
    fileName.textContent = 'AI-generated: ' + topic;
    previewWrap.hidden = false;

    results.hidden = true;
    btn.disabled = false;

    statusEl.textContent =
      'Diagram generated! You can now analyse it.';

    voiceStatus.textContent =
      'Diagram generated successfully.';

    say('Your diagram is ready. Say analyse this diagram to explore it.');

  } catch (error) {

    statusEl.textContent = error.message;
    voiceStatus.textContent = 'Image generation failed.';

    say('Sorry, I could not generate that diagram. ' + error.message);
  }
}