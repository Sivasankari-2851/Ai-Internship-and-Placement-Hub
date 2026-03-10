from flask import Flask, request, jsonify
from flask_cors import CORS
import PyPDF2
import io

app = Flask(__name__)
CORS(app)

JOB_SKILLS = ["python", "java", "javascript", "html", "css", "sql", "react", "node", "mongodb", "php"]

@app.route('/analyze-resume', methods=['POST'])
def analyze_resume():
    try:
        file = request.files['resume']
        pdf_reader = PyPDF2.PdfReader(io.BytesIO(file.read()))
        text = "".join([page.extract_text().lower() for page in pdf_reader.pages])

        found_skills = [skill for skill in JOB_SKILLS if skill in text]
        missing_skills = [skill for skill in JOB_SKILLS if skill not in found_skills]
        score = (len(found_skills) / 10) * 100

        return jsonify({"resume_score": round(score, 2), "missing_skills": missing_skills[:5]})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    app.run(port=5001, debug=True)