import os, base64, json
from flask import Flask, render_template, request, jsonify
import requests
app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 8 * 1024 * 1024
API_KEY = os.getenv('GEMINI_API_KEY', '')
MODEL = os.getenv('GEMINI_MODEL', 'gemini-3.5-flash-lite')
@app.get('/')
def index(): return render_template('index.html')

@app.post('/api/analyze')
def analyze():
    if not API_KEY: return jsonify(error='API key is not configured. Set GEMINI_API_KEY in your environment.'), 503
    image = request.files.get('image')
    if not image or not image.filename: return jsonify(error='Please choose an image first.'), 400
    mime = image.mimetype or 'image/png'
    if not mime.startswith('image/'): return jsonify(error='Please upload an image file.'), 400
    raw = image.read()
    if not raw: return jsonify(error='The selected image is empty.'), 400
    prompt = '''Analyze this educational diagram for an accessibility prototype. Return ONLY valid JSON with this structure: {"diagram_summary":"brief plain-language summary","components":[{"name":"component name","position":"simple relative position if discernible","function":"short educational explanation","haptic":"one of short, double, long, pulse"}],"caution":"mention uncertainty in labels or positions"}. Use at most 8 components. Do not invent details not visible. This AI output may contain mistakes.'''
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={API_KEY}'
    payload = {'contents':[{'parts':[{'text':prompt},{'inline_data':{'mime_type':mime,'data':base64.b64encode(raw).decode()}}]}], 'generationConfig':{'responseMimeType':'application/json'}}
    try:
        r = requests.post(url, json=payload, timeout=45); r.raise_for_status()
        data = r.json(); result = json.loads(data['candidates'][0]['content']['parts'][0]['text'])
        if not isinstance(result.get('components'), list): raise ValueError()
        return jsonify(result)
    except requests.HTTPError:
        print("Gemini HTTP status:", r.status_code)
        print("Gemini response:", r.text[:2000])
        return jsonify(error='Gemini HTTP error. Check terminal.'), 502

    except Exception as e:
        print("Other error:", repr(e))
        return jsonify(error='Unexpected error. Check terminal.'), 502

if __name__ == '__main__':
    app.run(host='0.0.0.0', debug=True, use_reloader=False, port=5001)