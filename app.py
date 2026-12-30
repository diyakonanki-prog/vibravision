
import os
import base64
import json
from dotenv import load_dotenv
from flask import Flask, render_template, request, jsonify
import requests

load_dotenv()

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 8 * 1024 * 1024

API_KEY = os.getenv('GEMINI_API_KEY', '')
MODEL = os.getenv('GEMINI_MODEL', 'gemini-3.5-flash-lite')



@app.get('/')
def index():
    return render_template('index.html')


@app.post('/api/analyze')
def analyze():
    if not API_KEY:
        return jsonify(error='The AI service is not configured. Please contact the project team.'), 503

    image = request.files.get('image')
    if not image or not image.filename:
        return jsonify(error='Please choose an image first.'), 400

    mime = image.mimetype or 'image/png'
    if not mime.startswith('image/'):
        return jsonify(error='Please upload an image file.'), 400

    raw = image.read()
    if not raw:
        return jsonify(error='The selected image is empty.'), 400

    prompt = '''Analyze this educational diagram for an accessibility learning prototype.
Return ONLY valid JSON with this structure:
{
  "diagram_summary": "brief plain-language summary",
  "components": [
    {"name": "component name", "position": "simple relative position if discernible", "function": "short educational explanation", "haptic": "one of short, double, long, pulse"}
  ],
  "caution": "mention uncertainty in labels or positions"
}
Use at most 8 components. Do not invent details that are not visible. If text is unclear, say so.'''

    url = f'https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={API_KEY}'
    payload = {
        'contents': [{'parts': [
            {'text': prompt},
            {'inline_data': {'mime_type': mime, 'data': base64.b64encode(raw).decode('ascii')}}
        ]}],
        'generationConfig': {'responseMimeType': 'application/json'}
    }

    try:
        response = requests.post(url, json=payload, timeout=60)
        response.raise_for_status()
        result_text = response.json()['candidates'][0]['content']['parts'][0]['text']
        result = json.loads(result_text)
        if not isinstance(result.get('components'), list):
            raise ValueError('Invalid component data')
        return jsonify(result)
    except requests.HTTPError:
        print('Gemini analysis error:', response.status_code, response.text[:2000])
        return jsonify(error='Diagram analysis failed. Please try again later.'), 502
    except (KeyError, ValueError, json.JSONDecodeError) as exc:
        print('Analysis response error:', repr(exc))
        return jsonify(error='The AI returned an unexpected analysis. Please try another image.'), 502
    except requests.RequestException as exc:
        print('Analysis request error:', repr(exc))
        return jsonify(error='Could not reach the AI service. Check your connection and try again.'), 502


@app.post('/api/assistant')
def assistant():
    if not API_KEY:
        return jsonify(error='The AI service is not configured. Please contact the project team.'), 503

    body = request.get_json(silent=True) or {}
    messages = body.get('messages', [])
    diagram = body.get('diagram') or {}

    if not isinstance(messages, list) or not messages:
        return jsonify(error='Please enter a message.'), 400

    # Accept only a short, plain-text conversation history from the browser.
    safe_messages = []
    for item in messages[-10:]:
        if not isinstance(item, dict) or item.get('role') not in ('user', 'assistant'):
            continue
        content = str(item.get('content', '')).strip()[:2000]
        if content:
            safe_messages.append({'role': 'user' if item['role'] == 'user' else 'model', 'parts': [{'text': content}]})

    if not safe_messages or safe_messages[-1]['role'] != 'user':
        return jsonify(error='Please send a new question.'), 400

    diagram_summary = str(diagram.get('diagram_summary', ''))[:1500]
    components = diagram.get('components', [])
    if not isinstance(components, list):
        components = []
    safe_components = []
    for component in components[:8]:
        if isinstance(component, dict):
            safe_components.append({
                'name': str(component.get('name', ''))[:120],
                'position': str(component.get('position', ''))[:200],
                'function': str(component.get('function', ''))[:500]
            })

    system_prompt = f'''You are the VibraVision AI Accessibility Companion, helping blind and low-vision learners use an educational diagram learning website.

Your responsibilities:
- Be welcoming, calm, concise, and clear. Use plain language and describe visual information in a useful sequence.
- Help the learner understand how to upload an image, start analysis, explore components, and use the controls.
- Answer questions about the current diagram using only the supplied analysis. Do not invent labels, positions, or details. If the analysis does not contain the answer, say what is unknown.
- Explain STEM concepts at the learner's requested level. Offer a simpler explanation when asked.
- Never claim you have opened a file picker, uploaded a file, started analysis, or changed a setting. The website controls handle those actions.
- If the user wants to upload a diagram, tell them to use the clearly labelled Choose an image button; the device's own accessible file picker will open.
- If they want analysis, explain they can say “analyse this diagram” or activate the Analyse diagram button. The site asks for confirmation before starting analysis.
- Do not claim that vibration reproduces a diagram. Haptics are only supplementary cues.
- Do not give medical advice. If a diagram is unclear, encourage checking it against trusted learning materials.

Current diagram analysis:
Summary: {diagram_summary or 'No diagram has been analysed yet.'}
Components: {json.dumps(safe_components, ensure_ascii=False)}'''

    contents = [{'role': 'user', 'parts': [{'text': system_prompt}]}] + safe_messages
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={API_KEY}'
    payload = {
        'contents': contents,
        'generationConfig': {'temperature': 0.4, 'maxOutputTokens': 500}
    }

    try:
        response = requests.post(url, json=payload, timeout=45)
        response.raise_for_status()
        data = response.json()
        answer = data['candidates'][0]['content']['parts'][0]['text'].strip()
        return jsonify(reply=answer)
    except requests.HTTPError:
        print('Gemini assistant error:', response.status_code, response.text[:2000])
        return jsonify(error='The assistant could not respond just now. Please try again.'), 502
    except (KeyError, IndexError, TypeError) as exc:
        print('Assistant response error:', repr(exc))
        return jsonify(error='The assistant returned an unexpected response. Please try again.'), 502
    except requests.RequestException as exc:
        print('Assistant request error:', repr(exc))
        return jsonify(error='Could not reach the AI service. Check your connection and try again.'), 502


if __name__ == '__main__':
    app.run(host='0.0.0.0', debug=True, use_reloader=False, port=5001)
