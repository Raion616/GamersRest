const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, 'gamerrest.db'));

db.pragma('foreign_keys = ON');

db.exec(`
    CREATE TABLE IF NOT EXISTS articles (
                                            id INTEGER PRIMARY KEY AUTOINCREMENT,
                                            title TEXT NOT NULL,
                                            link TEXT UNIQUE NOT NULL,
                                            pub_date TEXT,
                                            img_src TEXT,
                                            summary TEXT NOT NULL,
                                            category TEXT NOT NULL,
                                            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS games (
                                         id INTEGER PRIMARY KEY AUTOINCREMENT,
                                         slug TEXT UNIQUE NOT NULL,
                                         title TEXT NOT NULL,
                                         page_url TEXT NOT NULL,
                                         pub_date TEXT,
                                         best_price REAL,
                                         best_discount INTEGER,
                                         offer_count INTEGER NOT NULL DEFAULT 0,
                                         first_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
                                         last_seen DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS offers (
                                          id INTEGER PRIMARY KEY AUTOINCREMENT,
                                          game_id INTEGER NOT NULL,
                                          offer_no INTEGER NOT NULL,
                                          store_name TEXT NOT NULL,
                                          store_url TEXT NOT NULL,
                                          price REAL NOT NULL,
                                          discount_pct INTEGER NOT NULL,
                                          coupon TEXT,
                                          last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
                                          UNIQUE(game_id, offer_no),
        FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
        );
    CREATE TABLE IF NOT EXISTS users (
                                         id INTEGER PRIMARY KEY AUTOINCREMENT,
                                         username TEXT UNIQUE NOT NULL,
                                         email TEXT UNIQUE NOT NULL,
                                         password TEXT NOT NULL,
                                         token TEXT,
                                         created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
`);

// Safely add img_src if the articles table already exists in gamerrest.db
const columns = db.prepare(`PRAGMA table_info(articles)`).all();
if (!columns.some((col) => col.name === 'img_src')) {
    db.exec(`ALTER TABLE articles ADD COLUMN img_src TEXT`);
}

const upsertArticle = db.prepare(`
    INSERT INTO articles (title, link, pub_date, img_src, summary, category)
    VALUES (@title, @link, @pubDate, @imgSrc, @summary, @category)
        ON CONFLICT(link) DO UPDATE SET
        title = excluded.title,
                                 pub_date = excluded.pub_date,
                                 img_src = excluded.img_src,
                                 summary = excluded.summary,
                                 category = excluded.category
`);

const getAllArticles = db.prepare(`
    SELECT * FROM articles ORDER BY id DESC
`);

module.exports = {
    db,
    saveArticle: (article) => upsertArticle.run(article),
    getAllArticles: () => getAllArticles.all(),
    articleExists: (link, title) => Boolean(
        db.prepare('SELECT id FROM articles WHERE link = ? OR title = ?').get(link, title)
    )};