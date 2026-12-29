
import os
import base64
import json
from flask import Flask, render_template, request, jsonify
import requests

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 8 * 1024 * 1024

API_KEY = os.getenv('GEMINI_API_KEY', '')
MODEL = os.getenv('GEMINI_MODEL', 'gemini-3.5-flash-lite')

# Separate model for image generation
IMAGE_MODEL = os.getenv(
    'GEMINI_IMAGE_MODEL',
    'gemini-3.1-flash-image'
)


@app.get('/')
def index():
    return render_template('index.html')


# ==========================================
# ANALYSE AN UPLOADED DIAGRAM
# ==========================================

@app.post('/api/analyze')
def analyze():

    if not API_KEY:
        return jsonify(error='API key is not configured.'), 503

    image = request.files.get('image')

    if not image or not image.filename:
        return jsonify(error='Please choose an image first.'), 400

    mime = image.mimetype or 'image/png'

    if not mime.startswith('image/'):
        return jsonify(error='Please upload an image file.'), 400

    raw = image.read()

    if not raw:
        return jsonify(error='The selected image is empty.'), 400

    prompt = '''
    Analyze this educational diagram for an accessibility prototype.

    Return ONLY valid JSON with this structure:
    {
      "diagram_summary": "brief plain-language summary",
      "components": [
        {
          "name": "component name",
          "position": "simple relative position if discernible",
          "function": "short educational explanation",
          "haptic": "one of short, double, long, pulse"
        }
      ],
      "caution": "mention uncertainty in labels or positions"
    }

    Use at most 8 components.
    Do not invent details that are not visible.
    '''

    url = (
        f'https://generativelanguage.googleapis.com/'
        f'v1beta/models/{MODEL}:generateContent?key={API_KEY}'
    )

    payload = {
        'contents': [{
            'parts': [
                {'text': prompt},
                {
                    'inline_data': {
                        'mime_type': mime,
                        'data': base64.b64encode(raw).decode()
                    }
                }
            ]
        }],
        'generationConfig': {
            'responseMimeType': 'application/json'
        }
    }

    try:
        r = requests.post(url, json=payload, timeout=60)
        r.raise_for_status()

        data = r.json()
        result = json.loads(
            data['candidates'][0]['content']['parts'][0]['text']
        )

        if not isinstance(result.get('components'), list):
            raise ValueError('Invalid component data')

        return jsonify(result)

    except requests.HTTPError:
        print('Gemini analysis error:', r.status_code, r.text[:2000])
        return jsonify(error='Gemini analysis failed. Check terminal.'), 502

    except Exception as e:
        print('Analysis error:', repr(e))
        return jsonify(error='Unexpected analysis error.'), 502


# ==========================================
# GENERATE AN EDUCATIONAL DIAGRAM
# ==========================================

@app.post('/api/generate')
def generate():

    if not API_KEY:
        return jsonify(error='API key is not configured.'), 503

    body = request.get_json(silent=True) or {}
    topic = str(body.get('topic', '')).strip()

    if not topic:
        return jsonify(error='Please provide a diagram topic.'), 400

    if len(topic) > 300:
        return jsonify(error='Please keep the topic under 300 characters.'), 400

    prompt = f'''
    Create a clear educational STEM diagram about: {topic}.

    Requirements:
    - Use a clean, uncluttered layout.
    - Use a plain, high-contrast background.
    - Show the important parts clearly.
    - Use simple labels where appropriate.
    - Make it suitable for students learning the topic.
    - Do not add decorative or unrelated objects.
    '''

    url = (
        f'https://generativelanguage.googleapis.com/'
        f'v1beta/models/{IMAGE_MODEL}:generateContent?key={API_KEY}'
    )

    payload = {
        'contents': [{
            'parts': [{'text': prompt}]
        }],
        'generationConfig': {
            'responseModalities': ['IMAGE'],
            'imageConfig': {
                'imageSize': '1K'
            }
        }
    }

    try:
        r = requests.post(url, json=payload, timeout=120)
        r.raise_for_status()

        data = r.json()

        parts = data['candidates'][0]['content']['parts']

        for part in parts:
            image_data = part.get('inlineData') or part.get('inline_data')

            if image_data and image_data.get('data'):
                mime = image_data.get('mimeType') or image_data.get('mime_type') or 'image/png'

                return jsonify({
                    'image': (
                        f"data:{mime};base64,{image_data['data']}"
                    ),
                    'topic': topic
                })

        return jsonify(
            error='The model did not return an image. Please try again.'
        ), 502

    except requests.HTTPError:
        print('Gemini image error:', r.status_code, r.text[:2000])
        return jsonify(
            error='Image generation failed. Check terminal.'
        ), 502

    except Exception as e:
        print('Image generation error:', repr(e))
        return jsonify(
            error='Unexpected image generation error.'
        ), 502


if __name__ == '__main__':
    app.run(
        host='0.0.0.0',
        debug=True,
        use_reloader=False,
        port=5001
    )
