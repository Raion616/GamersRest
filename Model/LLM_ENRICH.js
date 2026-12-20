const path = require('path');
process.loadEnvFile(path.join(__dirname, 'llm', '.env'));
const express = require('express');
const { schema,InputSchema } = require("./llm/schema.js");
const fs = require('fs');
const OpenAI = require('openai');
const { saveArticle, articleExists } = require('./db.js');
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

const client = new OpenAI({
    baseURL: process.env.LLM_BASE_URL,
    apiKey: process.env.LLM_API_KEY
});

async function askModel(messages){
    const response = await client.chat.completions.create({
        model: process.env.LLM_MODEL,
        messages: messages,
        temperature: 0.2
    })
    return response.choices[0].message.content;
}

function parseValidation(rawText){
    try {
        const cleanText = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
        const parsedJson = JSON.parse(cleanText);

        const validation = schema.safeParse(parsedJson);
        if (!validation.success) {
            return { success: false, error: JSON.stringify(validation.error.format()) };
        }
        return { success: true, data: validation.data };
    } catch (error) {
        return { success: false, error: `JSON Parse Error: ${error.message}` };
    }
}

async function enrichItem(item, res) {
    const validation = InputSchema.safeParse(item);
    if (!validation.success) {
        return {status: 400, body: {error: "Invalid Data"}};
    }

    // Check database before calling the model
    if (articleExists(item.link, validation.data.title)) {
        console.log(`Skipping (already in DB): ${validation.data.title}`);
        return {status: 200, body: {skipped: true, title: validation.data.title}};
    }
        if (process.env.LLM_STUB === "1") {
            const stub = {
                summary: "This is a fake summary for testing our API.",
                category: "other"
            };
            saveArticle({
                title: validation.data.title,
                link: item.link || `manual-${Date.now()}`,
                pubDate: item.pubDate || "",
                imgSrc: item.imgSrc || "",
                summary: stub.summary,
                category: stub.category
            });
            return {status: 200, body: {saved: true, ...stub}};
        }

        try {
            const systemPrompt = fs.readFileSync(path.join(__dirname, 'llm', 'prompts', 'enrich-v1.md'), 'utf8');
            const userData = JSON.stringify({
                title: validation.data.title,
                description: validation.data.description,
                contentEncoded: validation.data.contentEncoded.slice(0, 2000)
            });

            const messages = [
                {role: "system", content: systemPrompt},
                {role: "user", content: userData}
            ];

            let rawText = await askModel(messages);
            let result = parseValidation(rawText);

            if (!result.success) {
                console.log("Attempt 1 failed. Triggering repair retry...");
                const repairMessage = `Your previous answer was rejected for this reason: ${result.error}\n\nBroken output:\n${rawText}\n\nReturn only corrected JSON matching the schema.`;
                messages.push({role: "assistant", content: rawText});
                messages.push({role: "user", content: repairMessage});

                rawText = await askModel(messages);
                result = parseValidation(rawText);
            }

            if (!result.success) {
                const quarantineRecord = {
                    timestamp: new Date().toISOString(),
                    input: item,
                    error: result.error,
                    raw_output: rawText,
                    prompt_version: "enrich-v1.md"
                };
                const logsDir = path.join(__dirname, 'logs');
                if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir);
                fs.appendFileSync(path.join(logsDir, 'quarantine.jsonl'), JSON.stringify(quarantineRecord) + '\n');

                return {
                    status: 422,
                    body: {
                        error: "Unprocessable Entity: Model failed to return valid data after repair.",
                        details: result.error
                    }
                };
            }

            saveArticle({
                title: validation.data.title,
                link: item.link || `manual-${Date.now()}`,
                pubDate: item.pubDate || "",
                imgSrc: item.imgSrc || "",
                summary: result.data.summary,
                category: result.data.category
            });

            return {status: 200, body: {saved: true, title: validation.data.title, ...result.data}};
        } catch (error) {
            console.error("AI Call Error:", error);
            return {
                status: 500,
                body: {error: "Model call failed", details: error.message}
            };
        }

}
async function EnrichAll() {
    try {
        const feedData = JSON.parse(fs.readFileSync(path.join(__dirname, 'enrich-feed.json'), 'utf8'));
        const items = feedData.items || [];
        let saved = 0;
        let skipped = 0;
        let failed = 0;

        for (let i = 0; i < items.length; i++) {
            console.log(`Processing ${i + 1}/${items.length}: ${items[i].title}`);
            const out = await enrichItem(items[i]);
            if (out.body?.skipped) skipped++;
            else if (out.status === 200) saved++;
            else failed++;
        }

        console.log(`total: ${items.length}, saved: ${saved}, skipped: ${skipped}, failed: ${failed}`);
    } catch (error) {
       console.log(`Batch enrich failed, details: ${error.message}`);
        process.exitCode = 1;
    }
}
EnrichAll();
