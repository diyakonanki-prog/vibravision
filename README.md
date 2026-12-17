# VibraVision Round 2 starter prototype

Beginner-friendly Flask web app: upload an educational diagram, receive AI-generated component explanations, hear them with browser speech synthesis, and trigger simple vibration cues.

## Requirements
- Python 3.10+
- Gemini API key (keep private)
- Android Chrome recommended for vibration testing

## Run locally
1. Open this folder in VS Code.
2. Create a Python virtual environment and activate it.
3. Install dependencies: `pip install -r requirements.txt`
4. Set environment variable `GEMINI_API_KEY` to your API key. macOS/Linux: `export GEMINI_API_KEY="your-key"`; Windows PowerShell: `$env:GEMINI_API_KEY="your-key"`.
5. Optional: set `GEMINI_MODEL` to a model available to your account. Default is `gemini-2.5-flash`.
6. Run `python app.py` and open `http://127.0.0.1:5000`.

## Included
- Image upload and preview (8 MB limit)
- Gemini image interpretation returning JSON component list
- Component cards with spoken descriptions
- Simple user-triggered haptic patterns
- Basic responsive and screen-reader-friendly UI

## Limitations and safety
- AI may make errors in identifying components/locations; use clear diagrams and independently verify outputs.
- Haptics are simple assigned cues, not tactile reproduction of a complete image.
- Browser vibration support varies; test on Android Chrome.
- Speech recognition, image generation, accounts and storage are not included in this starter.
- Uploaded images are sent to the configured AI service for interpretation. Do not use sensitive images; explain this to testers and obtain consent.
- Before deployment, disable debug mode, add rate limiting and production security controls.

## Suggested 4-person work split
- Member 1: frontend HTML/CSS and interface refinement
- Member 2: Flask/API integration
- Member 3: audio/haptics and Android testing
- Member 4: QA, PPT, demo narration, repository coordination

Never commit an API key. Keep secrets in environment variables or hosting secret settings.
