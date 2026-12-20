const z = require("zod");
const schema =z.object({
    summary: z.string(),
    category: z.enum(["Action", "RPG", "Racing", "Open World", "Dev News", "Esports"])
})
const InputSchema = z.object({
    title: z.string().min(1),
    description: z.string().optional().default(""),
    contentEncoded: z.string().optional().default("")
});
module.exports = { schema,InputSchema };