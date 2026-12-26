import "dotenv/config";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

const ai = API_KEY
  ? new GoogleGenAI({ apiKey: API_KEY })
  : null;

app.disable("x-powered-by");

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "blob:"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"]
    }
  }
}));

app.use(express.json({ limit: "12mb" }));

app.use(express.static(path.join(__dirname, "public")));

const limiter = rateLimit({
  windowMs: 60000,
  limit: 12,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    service: "Sojib AI Pro",
    configured: Boolean(API_KEY)
  });
});

app.post("/api/chat", limiter, async (req, res) => {
  try {
    if (!ai) {
      return res.status(503).json({
        error: "Gemini API Key সেট করা হয়নি।"
      });
    }

    const {
      message,
      history = [],
      attachment,
      model
    } = req.body || {};

    if ((!message || typeof message !== "string") && !attachment) {
      return res.status(400).json({
        error: "একটি বার্তা লিখুন।"
      });
    }

    if (history.length > 16 || !Array.isArray(history)) {
      return res.status(400).json({
        error: "Chat history invalid."
      });
    }

    const allowed = [
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite"
    ];

    const selectedModel = allowed.includes(model)
      ? model
      : MODEL;

    const contents = [];

    for (const item of history.slice(-12)) {
      if (
        item &&
        ["user", "model"].includes(item.role) &&
        typeof item.text === "string"
      ) {
        contents.push({
          role: item.role,
          parts: [{ text: item.text.slice(0, 12000) }]
        });
      }
    }

    const parts = [];

    if (attachment?.inlineData) {
      const mimeType = attachment.inlineData.mimeType;
      const data = attachment.inlineData.data;

      if (
        !mimeType?.startsWith("image/") ||
        !data ||
        data.length > 8000000
      ) {
        return res.status(400).json({
          error: "ছবির ফাইলটি সমর্থিত নয়।"
        });
      }

      parts.push({
        inlineData: { mimeType, data }
      });
    }

    if (attachment?.text) {
      parts.push({
        text: String(attachment.text).slice(0, 14000)
      });
    }

    if (message?.trim()) {
      parts.push({ text: message.trim() });
    }

    if (!parts.length) {
      parts.push({
        text: "সংযুক্ত ফাইলটি বিশ্লেষণ করো।"
      });
    }

    contents.push({
      role: "user",
      parts
    });

    const result = await ai.models.generateContent({
      model: selectedModel,
      contents,
      config: {
        systemInstruction:
          "You are Sojib AI Pro, a helpful AI assistant. Reply in the user's language. The project credits Sojib and Minhaj. Gemini is the model provider.",
        maxOutputTokens: 4096,
        temperature: 0.7
      }
    });

    res.json({
      answer: result.text || "কোনো উত্তর পাওয়া যায়নি।",
      model: selectedModel
    });

  } catch (error) {
    console.error("AI Error:", error);

    res.status(500).json({
      error: "AI সার্ভারে সমস্যা হয়েছে।"
    });
  }
});

app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({
      error: "API route পাওয়া যায়নি।"
    });
  }

  res.sendFile(
    path.join(__dirname, "public", "index.html")
  );
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Sojib AI Pro server started on port " + PORT);
});
