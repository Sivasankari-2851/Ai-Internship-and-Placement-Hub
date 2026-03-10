const express = require("express");
const mysql = require("mysql2"); 
const cors = require("cors");
const bodyParser = require("body-parser");
const multer = require("multer");
const axios = require("axios");
const FormData = require("form-data");
const fs = require("fs");
const path = require("path");

const app = express();

// 'uploads' ஃபோல்டர் செக்
const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) { fs.mkdirSync(uploadDir); }

// CORS Fix
app.use(cors({ origin: "*" })); 
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const upload = multer({ dest: "uploads/" });

// MySQL Connection
const db = mysql.createConnection({
    host: "127.0.0.1",
    user: "root",
    password: "", 
    database: "placement_hub",
    port: 3306
});

db.connect((err) => {
    if (err) console.error("❌ MySQL Error:", err.message);
    else console.log("✅ MySQL Connected Successfully");
});

// 1. STUDENT REGISTRATION & AI SCORE
app.post("/api/student/save", upload.single("resume"), async (req, res) => {
    try {
        const { name, email, password, skills, cgpa, interests } = req.body;
        const pythonFormData = new FormData();
        pythonFormData.append("resume", fs.createReadStream(req.file.path));

        const aiResponse = await axios.post("http://127.0.0.1:5001/analyze-resume", pythonFormData, {
            headers: pythonFormData.getHeaders(),
            timeout: 60000
        });

        const sql = `INSERT INTO students (name, email, password, skills, cgpa, interests, score) 
                     VALUES (?, ?, ?, ?, ?, ?, ?) 
                     ON DUPLICATE KEY UPDATE name=VALUES(name), score=VALUES(score)`;
        
        db.query(sql, [name, email, password, skills, cgpa, interests, aiResponse.data.resume_score], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
            res.json({ message: "Success", score: aiResponse.data.resume_score, suggestions: aiResponse.data.missing_skills || [] });
        });
    } catch (error) {
        res.status(500).json({ error: "AI Server Error" });
    }
});

// 2. ROLE-BASED LOGIN
app.post("/login", (req, res) => {
    const { email, password, role } = req.body;
    let tableName = (role === "student") ? "students" : (role === "admin" ? "admins" : "companies");
    db.query(`SELECT * FROM ${tableName} WHERE email=? AND password=?`, [email, password], (err, result) => {
        if (result && result.length > 0) res.json({ message: "success", user: result[0] });
        else res.status(401).json({ error: "Invalid Credentials" });
    });
});

// 3. JOB & COMPANY APIs
app.post("/api/job/post", (req, res) => {
    const { title, skills, min_cgpa } = req.body;
    db.query("INSERT INTO jobs (title, skills, min_cgpa) VALUES (?, ?, ?)", [title, skills, min_cgpa], (err) => {
        if (err) return res.status(500).json(err);
        res.json({ message: "Job Posted Successfully!" });
    });
});

app.get("/api/students/shortlist", (req, res) => {
    const { minCgpa, skills } = req.query; 
    db.query("SELECT * FROM students WHERE cgpa >= ? AND skills LIKE ? ORDER BY score DESC", [minCgpa || 0, `%${skills || ''}%`], (err, results) => {
        if (err) return res.status(500).json(err);
        res.json(results);
    });
});

// 4. CHATBOT API
app.post('/api/chatbot', (req, res) => {
    const userMsg = req.body.message.toLowerCase();
    let reply = "Try asking about 'Resume', 'Jobs', or 'Interview'.";
    if (userMsg.includes("hi")) reply = "Hello! I am your AI Placement Assistant.";
    if (userMsg.includes("resume")) reply = "Upload your resume in the portal for AI analysis.";
    res.json({ reply });
});

// 5. ADMIN STATS
app.get('/api/admin/stats', (req, res) => {
    db.query("SELECT (SELECT COUNT(*) FROM students) as students, (SELECT COUNT(*) FROM jobs) as jobs, (SELECT AVG(score) FROM students) as avgAI", (err, result) => {
        res.json(result[0]);
    });
});

app.listen(8000, () => console.log("🚀 Server running on http://127.0.0.1:8000"));