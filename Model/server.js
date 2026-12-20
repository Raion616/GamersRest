const path = require('path');
process.loadEnvFile(path.join(__dirname, 'llm', '.env'));
const express = require('express');
const { db, getAllArticles } = require('./db.js');
const jwt = require('jsonwebtoken');

const app = express();
app.use(express.json());
app.use((req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});
const PORT = 3000;

app.get('/articles', (req, res) => {
    return res.json(getAllArticles());
});

// Single news article by id
app.get('/articles/:id', (req, res) => {
    const id = Number(req.params.id);
    const article = db.prepare('SELECT * FROM articles WHERE id = ?').get(id);
    if (!article) {
        return res.status(404).json({ error: 'Article not found' });
    }
    return res.json(article);
});

// All games (deals)
app.get('/games', (req, res) => {
    const games = db.prepare('SELECT * FROM games ORDER BY last_seen DESC').all();
    return res.json(games);
});

// All offers (or filter by ?game_id=...)
app.get('/offers', (req, res) => {
    if (req.query.game_id) {
        const offers = db
            .prepare('SELECT * FROM offers WHERE game_id = ? ORDER BY offer_no')
            .all(Number(req.query.game_id));
        return res.json(offers);
    }
    const offers = db.prepare('SELECT * FROM offers ORDER BY game_id, offer_no').all();
    return res.json(offers);
});
app.post('/auth/signup', (req, res) => {
        const username = String(req.body.username || '').trim();
        const email = String(req.body.email || '').trim();
        const password = String(req.body.password || '');
        const confirmPassword = String(req.body.confirmPassword || '');

        const usernameRegex = /^[A-Za-z0-9_]{3,20}$/;
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}$/;

        const errors = [];

        if (!usernameRegex.test(username)) {
            errors.push('Invalid username (3-20 chars, letters, numbers, underscores only).');
        }
        if (!emailRegex.test(email)) {
            errors.push('Invalid email address.');
        }
        if (!passwordRegex.test(password)) {
            errors.push('Invalid password (min 6 chars, with uppercase, lowercase, and a number).');
        }
        if (password !== confirmPassword) {
            errors.push('Passwords do not match.');
        }

        if (errors.length > 0) {
            return res.status(400).json({ error: errors.join('\n') });
        }

        // Check if username or email is already taken
        const existing = db
            .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
            .get(username, email);

        if (existing) {
            return res.status(409).json({ error: 'Username or email is already in use.' });
        }

    const result = db
        .prepare('INSERT INTO users (username, email, password) VALUES (?, ?, ?)')
        .run(username, email, password);

    const token = jwt.sign(
        { id: Number(result.lastInsertRowid), username },
        process.env.JWT_SECRET,
        { expiresIn: '72h', algorithm: 'HS256' }
    );

    return res.status(201).json({
        token,
        user: { id: Number(result.lastInsertRowid), username, email }
    });
});
app.post('/auth/login', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({error: "Please enter both username and password."});
    }
    const user = db
        .prepare('SELECT id, username, email FROM users WHERE username = ? AND password = ?')
        .get(username, password);

    if (!user) {
        return res.status(401).json({ error: 'Invalid username or password.' });
    }
    const token = jwt.sign(
        { id: Number(user.lastInsertRowid), username },
        process.env.JWT_SECRET,
        { expiresIn: '72h', algorithm: 'HS256' }
    );
    return res.json({ token });
});
app.listen(PORT, () => {
    console.log(`Server running on : http://localhost:63342/New%20folder/View/index.html`);
});
