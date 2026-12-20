'use strict';

const cheerio = require('cheerio');
const { db } = require('./db');

const FEED_URL = 'https://isthereanydeal.com/feeds/US/USD/deals.rss';
const FEED_TIMEOUT_MS = 20000;
const MAX_GAMES = 500;
const OFFER_PATTERN = /<b>\$([0-9.]+)<\/b>\s*\(<i>-?([0-9]+)\%<\/i>\)\s*(?:with\s+(\S+)\s*)?on\s+<a href="([^"]+)"[^>]*>([^<]+)<\/a>/i;

const findGameStmt = db.prepare('SELECT id FROM games WHERE slug = ?');

const gameInsertStmt = db.prepare(`
    INSERT INTO games
        (slug, title, page_url, pub_date, best_price, best_discount, offer_count, first_seen, last_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
`);

const gameUpdateStmt = db.prepare(`
    UPDATE games
    SET title         = ?,
        page_url      = ?,
        pub_date      = ?,
        best_price    = ?,
        best_discount = ?,
        offer_count   = ?,
        last_seen     = CURRENT_TIMESTAMP
    WHERE id = ?
`);

const storedOffersStmt = db.prepare('SELECT offer_no FROM offers WHERE game_id = ?');

const offerInsertStmt = db.prepare(`
    INSERT INTO offers
    (game_id, offer_no, store_name, store_url, price, discount_pct, coupon, last_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
`);

const offerUpdateStmt = db.prepare(`
    UPDATE offers
    SET store_name   = ?,
        store_url    = ?,
        price        = ?,
        discount_pct = ?,
        coupon       = ?,
        last_seen    = CURRENT_TIMESTAMP
    WHERE game_id = ? AND offer_no = ?
`);

const trimOffersStmt = db.prepare('DELETE FROM offers WHERE game_id = ? AND offer_no > ?');

function cut(value, length) {
    return Array.from(String(value === null || value === undefined ? '' : value))
        .slice(0, length)
        .join('');
}

function isNumeric(value) {
    if (typeof value === 'number') {
        return Number.isFinite(value);
    }
    if (typeof value === 'string' && value.trim() !== '') {
        return Number.isFinite(Number(value));
    }
    return false;
}

function roundPrice(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function pad(number) {
    return String(number).padStart(2, '0');
}

const MONTHS = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
};

function sqlDateTime(raw) {
    const text = String(raw === null || raw === undefined ? '' : raw).trim();
    if (text === '') {
        return null;
    }

    const rss = /^(?:[A-Za-z]{3},\s*)?(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:[+-]\d{4}|[+-]\d{2}:\d{2}|Z|UTC|GMT)$/.exec(text);
    if (rss) {
        const month = MONTHS[rss[2].toLowerCase()];
        if (!month) {
            return null;
        }
        return rss[3] + '-' + pad(month) + '-' + pad(rss[1]) + ' ' +
            pad(rss[4]) + ':' + rss[5] + ':' + (rss[6] || '00');
    }

    const date = new Date(text);
    if (Number.isNaN(date.getTime())) {
        return null;
    }
    return date.getUTCFullYear() + '-' + pad(date.getUTCMonth() + 1) + '-' +
        pad(date.getUTCDate()) + ' ' + pad(date.getUTCHours()) + ':' +
        pad(date.getUTCMinutes()) + ':' + pad(date.getUTCSeconds());
}

function readGame(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return { skipGame: true };
    }

    const pageUrl = String(input.page_url === null || input.page_url === undefined ? '' : input.page_url).trim();
    const title = String(input.title === null || input.title === undefined ? '' : input.title).trim();

    let slug = String(input.slug === null || input.slug === undefined ? '' : input.slug).trim();
    if (slug === '') {
        const fromLink = /\/game\/([^/]+)\//.exec(pageUrl);
        if (fromLink) {
            slug = fromLink[1];
        }
    }
    if (slug === '') {
        slug = String(input.guid === null || input.guid === undefined ? '' : input.guid).split('@')[0];
    }
    if (slug === '' || title === '' || pageUrl === '') {
        return { skipGame: true };
    }

    const offers = [];
    let skippedOffers = 0;
    const offerInput = Array.isArray(input.offers) ? input.offers : [];

    for (const offer of offerInput) {
        if (!offer || typeof offer !== 'object' || Array.isArray(offer)) {
            skippedOffers++;
            continue;
        }

        const storeName = String(offer.store_name === null || offer.store_name === undefined ? '' : offer.store_name).trim();
        const storeUrl = String(offer.store_url === null || offer.store_url === undefined ? '' : offer.store_url).trim();
        const price = offer.price === undefined ? null : offer.price;
        const discount = offer.discount_pct === undefined ? null : offer.discount_pct;

        if (storeName === '' || storeUrl === '' || !isNumeric(price) || !isNumeric(discount)) {
            skippedOffers++;
            continue;
        }

        const priceValue = Number(price);
        const discountValue = Math.trunc(Number(discount));
        if (priceValue < 0 || discountValue < 0 || discountValue > 100) {
            skippedOffers++;
            continue;
        }

        let coupon = offer.coupon;
        if (typeof coupon !== 'string' || coupon.trim() === '') {
            coupon = null;
        } else {
            coupon = cut(coupon.trim(), 50);
        }

        offers.push({
            offer_no: offers.length + 1,
            store_name: cut(storeName, 100),
            store_url: cut(storeUrl, 500),
            price: roundPrice(priceValue),
            discount_pct: discountValue,
            coupon: coupon
        });
    }

    return {
        slug: cut(slug, 190),
        title: cut(title, 255),
        page_url: cut(pageUrl, 500),
        pub_date: sqlDateTime(input.pub_date),
        best_price: offers.length ? offers[0].price : null,
        best_discount: offers.length ? offers[0].discount_pct : null,
        offer_count: offers.length,
        offers: offers,
        skippedOffers: skippedOffers
    };
}

const saveGamesTx = db.transaction((games) => {
    const counts = {
        games: 0,
        offers: 0,
        games_inserted: 0,
        games_updated: 0,
        offers_inserted: 0,
        offers_updated: 0,
        removed_offers: 0,
        skipped_games: 0,
        skipped_offers: 0
    };

    for (const input of games) {
        const game = readGame(input);
        if (game.skipGame) {
            counts.skipped_games++;
            continue;
        }
        counts.skipped_offers += game.skippedOffers;

        const found = findGameStmt.get(game.slug);
        let gameId;

        if (!found) {
            const gameResult = gameInsertStmt.run(
                game.slug,
                game.title,
                game.page_url,
                game.pub_date,
                game.best_price,
                game.best_discount,
                game.offer_count
            );
            gameId = Number(gameResult.lastInsertRowid);
            counts.games_inserted++;
        } else {
            gameId = found.id;
            gameUpdateStmt.run(
                game.title,
                game.page_url,
                game.pub_date,
                game.best_price,
                game.best_discount,
                game.offer_count,
                gameId
            );
            counts.games_updated++;
        }
        counts.games++;

        const storedRows = storedOffersStmt.all(gameId);
        const stored = new Set(storedRows.map((row) => Number(row.offer_no)));

        for (const offer of game.offers) {
            if (stored.has(offer.offer_no)) {
                offerUpdateStmt.run(
                    offer.store_name,
                    offer.store_url,
                    offer.price,
                    offer.discount_pct,
                    offer.coupon,
                    gameId,
                    offer.offer_no
                );
                counts.offers_updated++;
            } else {
                offerInsertStmt.run(
                    gameId,
                    offer.offer_no,
                    offer.store_name,
                    offer.store_url,
                    offer.price,
                    offer.discount_pct,
                    offer.coupon
                );
                counts.offers_inserted++;
            }
            counts.offers++;
        }

        const trimResult = trimOffersStmt.run(gameId, game.offer_count);
        counts.removed_offers += trimResult.changes;
    }

    return counts;
});

function saveGames(games) {
    const started = process.hrtime.bigint();
    const counts = saveGamesTx(games);
    counts.seconds = Math.round(Number(process.hrtime.bigint() - started) / 1e7) / 100;
    return counts;
}

async function fetchFeedXml() {
    let response;
    try {
        response = await fetch(FEED_URL, {
            headers: {
                'User-Agent': 'CS380-deals-proxy/1.0',
                'Accept': 'application/rss+xml, application/xml;q=0.9, */*;q=0.8'
            },
            signal: AbortSignal.timeout(FEED_TIMEOUT_MS)
        });
    } catch (error) {
        const reason = error.name === 'TimeoutError'
            ? 'the request took longer than ' + (FEED_TIMEOUT_MS / 1000) + ' s'
            : ((error.cause && (error.cause.message || error.cause.code)) || error.message);
        throw new Error(reason);
    }

    if (!response.ok) {
        throw new Error('the feed answered HTTP ' + response.status);
    }

    const xml = await response.text();
    if (xml.trim() === '') {
        throw new Error('the feed answered with an empty body');
    }
    return xml;
}

function offersFromDescription(description) {
    const offers = [];
    for (const rawLine of description.split(/<br\s*\/?>/i)) {
        const line = rawLine.trim();
        if (line === '') {
            continue;
        }
        const match = OFFER_PATTERN.exec(line);
        if (!match) {
            continue;
        }
        offers.push({
            offer_no: offers.length + 1,
            price: Number(match[1]),
            discount_pct: Number(match[2]),
            coupon: match[3] || null,
            store_url: match[4],
            store_name: match[5].trim()
        });
    }
    return offers;
}

function gamesFromFeed(xml) {
    const $ = cheerio.load(xml, { xmlMode: true, decodeEntities: false });
    const games = [];

    $('item').each((index, item) => {
        if (games.length >= MAX_GAMES) {
            return false;
        }
        const field = (name) => $(item).children(name).first().text().trim();
        const pageUrl = field('link');
        const offers = offersFromDescription(field('description'));
        games.push({
            guid: field('guid'),
            title: field('title'),
            page_url: pageUrl,
            pub_date: field('pubDate'),
            offers: offers
        });
    });
    return games;
}

async function syncFeedToDatabase() {
    const xml = await fetchFeedXml();
    const games = gamesFromFeed(xml);
    if (games.length === 0) {
        throw new Error('the feed did not contain any games');
    }
    return saveGames(games);
}

async function main() {
    try {
        const summary = await syncFeedToDatabase();
        console.log('Sync complete:', summary);
    } catch (error) {
        console.error('Sync failed:', error.message);
        process.exitCode = 1;
    }
}

main();