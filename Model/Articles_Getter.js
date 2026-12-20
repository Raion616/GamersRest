import axios from 'axios';
import * as cheerio from 'cheerio';
import fs from 'fs/promises';

async function fetchAndParseRSS(feedUrl) {
    try {
        console.log(`Fetching RSS feed from: ${feedUrl}`);
        const response = await axios.get(feedUrl, {
            headers: {
                'User-Agent': 'GamerRest - gaming news and offers'
            }
        });

        const xmlData = response.data;
        const $ = cheerio.load(xmlData, { xmlMode: true });

        const channelTitle = $('channel > title').text().trim();
        const channelDescription = $('channel > description').text().trim();

        console.log(`Channel Title: ${channelTitle}`);
        console.log(`Channel Description: ${channelDescription}\n`);

        const items = [];

        console.log('--- RSS Items ---');
        $('item').each((index, element) => {
            const title = $(element).find('title').text().trim();
            const link = $(element).find('link').text().trim();
            const pubDate = $(element).find('pubDate').text().trim();
            const description = $(element).find('description').text().trim();
            const contentEncoded = $(element).find('content\\:encoded, encoded').text().trim();
            const mediaUrl =
                $(element).find('media\\:content, content').attr('url') ||
                $(element).find('enclosure').attr('url') ||
                '';

            let imgSrc = mediaUrl;
            if (!imgSrc && (contentEncoded || description)) {
                const $html = cheerio.load(contentEncoded || description);
                imgSrc = $html('img').first().attr('src') || '';
            }

            items.push({
                title,
                link,
                pubDate,
                imgSrc,
                description,
                contentEncoded
            });
        });

        const feedData = {
            channel: {
                title: channelTitle,
                description: channelDescription
            },
            items: items
        };

        await fs.writeFile('enrich-feed.json', JSON.stringify(feedData, null, 2), 'utf-8');
        console.log('\nSuccessfully saved parsed data with content to enrich-feed.json!');

    } catch (error) {
        console.error('Error fetching or parsing RSS feed:', error.message);
    }
}

const rssUrl = 'https://feeds.feedburner.com/ign/games-all';
fetchAndParseRSS(rssUrl);
