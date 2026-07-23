from flask import Flask, request, jsonify
from flask_cors import CORS
import base64, os, uuid, io
from PIL import Image

app = Flask(__name__)
CORS(app)

CAPTURE_FOLDER = 'static/captures'
os.makedirs(CAPTURE_FOLDER, exist_ok=True)

@app.route('/api/hello', methods=['GET'])
def hello():
    return jsonify({})

@app.route('/api/capture', methods=['POST'])
def capture():
    data = request.json
    image_data = data['image']

    header, encoded = image_data.split(',', 1)
    img_bytes = base64.b64decode(encoded)
    img = Image.open(io.BytesIO(img_bytes)).convert('RGB')

    filename = f"{uuid.uuid4().hex}.png"
    filepath = os.path.join(CAPTURE_FOLDER, filename)
    img.save(filepath)

    return jsonify({
        'success': True,
        'filename': filename,
        'url': f'/static/captures/{filename}'
    })

@app.route('/api/gallery', methods=['GET'])
def gallery():
    files = sorted(os.listdir(CAPTURE_FOLDER), reverse=True)
    return jsonify({'files': [f'/static/captures/{f}' for f in files]})

if __name__ == '__main__':
    app.run(debug=True, port=5000)