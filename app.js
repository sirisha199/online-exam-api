// ✅ app.js - Single file Online Exam API with MongoDB & Authentication
// Run: npm install express mongoose body-parser uuid bcrypt jsonwebtoken

const express = require('express');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 3000;
const SECRET_KEY = 'your_secret_key';

app.use(bodyParser.json());

// --- Connect to MongoDB ---
mongoose.connect('mongodb://127.0.0.1:27017/onlineexam')
  .then(() => console.log('MongoDB Connected'))
  .catch(err => console.error('MongoDB Connection Error:', err));

// --- Schemas ---
const studentSchema = new mongoose.Schema({
  _id: { type: String, default: uuidv4 },
  name: String,
  email: { type: String, unique: true },
  password: String
});

const questionSchema = new mongoose.Schema({
  question: String,
  options: [String],
  answer: String
});

const examSchema = new mongoose.Schema({
  _id: { type: String, default: uuidv4 },
  title: String,
  questions: [questionSchema]
});

const resultSchema = new mongoose.Schema({
  _id: { type: String, default: uuidv4 },
  studentId: String,
  examId: String,
  score: Number,
  total: Number
});

const Student = mongoose.model('Student', studentSchema);
const Exam = mongoose.model('Exam', examSchema);
const Result = mongoose.model('Result', resultSchema);

// --- Middleware: JWT Authentication ---
const auth = async (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Access denied. No token provided.' });

  try {
    const decoded = jwt.verify(token, SECRET_KEY);
    req.studentId = decoded.id;
    next();
  } catch (err) {
    res.status(400).json({ error: 'Invalid token' });
  }
};

// --- Routes ---
// Root
app.get('/', (req, res) => res.send('Welcome to Online Exam API with Authentication!'));

// Register
app.post('/register', async (req, res) => {
  const { name, email, password } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const student = new Student({ name, email, password: hashedPassword });
    await student.save();
    res.json({ message: 'Student registered successfully' });
  } catch (err) {
    res.status(400).json({ error: 'Email already exists' });
  }
});

// Login
app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const student = await Student.findOne({ email });
  if (!student) return res.status(400).json({ error: 'Invalid email or password' });

  const validPass = await bcrypt.compare(password, student.password);
  if (!validPass) return res.status(400).json({ error: 'Invalid email or password' });

  const token = jwt.sign({ id: student._id }, SECRET_KEY, { expiresIn: '1h' });
  res.json({ token });
});

// Create Exam
app.post('/exams', auth, async (req, res) => {
  const { title, questions } = req.body;
  const exam = new Exam({ title, questions });
  await exam.save();
  res.json(exam);
});

// Get All Exams
app.get('/exams', auth, async (req, res) => {
  const exams = await Exam.find();
  res.json(exams);
});

// Submit Exam
app.post('/submit/:examId', auth, async (req, res) => {
  const { answers } = req.body;
  const exam = await Exam.findById(req.params.examId);
  if (!exam) return res.status(404).json({ error: 'Exam not found' });

  let score = 0;
  exam.questions.forEach((q, i) => {
    if (answers[i] && answers[i].toLowerCase() === q.answer.toLowerCase()) score++;
  });

  const result = new Result({
    studentId: req.studentId,
    examId: exam._id,
    score,
    total: exam.questions.length
  });

  await result.save();
  res.json({ message: 'Exam submitted successfully', score, total: exam.questions.length });
});

// Get Results
app.get('/results/:examId', auth, async (req, res) => {
  const results = await Result.find({ examId: req.params.examId });
  if (!results || results.length === 0) return res.status(404).json({ error: 'No results found' });

  const totalScores = results.reduce((sum, r) => sum + r.score, 0);
  const avgScore = (totalScores / results.length).toFixed(2);
  res.json({ totalSubmissions: results.length, averageScore: avgScore, results });
});

// --- Start Server ---
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));



