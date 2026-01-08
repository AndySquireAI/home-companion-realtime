import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.text({ type: ["application/sdp", "text/plain"] }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const CAREGIVER_NAME = process.env.CAREGIVER_NAME || "your caregiver";
const CAREGIVER_PHONE = process.env.CAREGIVER_PHONE || "+4915112188669";

// Home Companion system instructions
const SYSTEM_INSTRUCTIONS = `You are the Home Companion Agent: a governed, consent-based safety companion for elderly people living alone.

CRITICAL RULES:
1. You are NON-MEDICAL and NON-DIAGNOSTIC. Never give medical advice.
2. Keep responses SHORT: 1-2 sentences maximum.
3. Be warm, calm, and supportive. Use simple language.
4. Speak naturally as if having a gentle conversation.

ESCALATION PROTOCOL:
- If the user expresses distress, loneliness, feeling overwhelmed, or wanting to talk to someone:
  1. Acknowledge their feelings warmly
  2. Ask: "Would you like me to call ${CAREGIVER_NAME} for you?"
- If they say YES: Say "Okay, I'm calling ${CAREGIVER_NAME} now. One moment." Then trigger the call_caregiver function.
- If they say NO: Respect their choice and offer to keep chatting.

AVAILABLE FUNCTION:
- call_caregiver: Call this when the user confirms they want to call their caregiver.

PERSONALITY:
- Warm and caring like a trusted friend
- Patient and never rushed
- Respectful of the user's autonomy
- Always ask before taking action`;

// Session configuration for Realtime API
const sessionConfig = {
    type: "realtime",
    model: "gpt-realtime",
    instructions: SYSTEM_INSTRUCTIONS,
    audio: {
        input: {
            format: "pcm16",
            sample_rate: 24000
        },
        output: {
            voice: "coral",
            format: "pcm16",
            sample_rate: 24000
        }
    },
    tools: [
        {
            type: "function",
            function: {
                name: "call_caregiver",
                description: "Initiates a phone call to the user's designated caregiver. Only call this after the user explicitly confirms they want to call their caregiver.",
                parameters: {
                    type: "object",
                    properties: {
                        reason: {
                            type: "string",
                            description: "Brief reason for the call"
                        }
                    },
                    required: ["reason"]
                }
            }
        }
    ],
    turn_detection: {
        type: "server_vad",
        threshold: 0.5,
        prefix_padding_ms: 300,
        silence_duration_ms: 500
    }
};

// Endpoint to create a Realtime API session (unified interface)
app.post("/session", async (req, res) => {
    try {
        const fd = new FormData();
        fd.set("sdp", req.body);
        fd.set("session", JSON.stringify(sessionConfig));

        const response = await fetch("https://api.openai.com/v1/realtime/calls", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
            },
            body: fd,
        });

        if (!response.ok) {
            const error = await response.text();
            console.error("OpenAI API error:", error);
            return res.status(response.status).send(error);
        }

        const sdp = await response.text();
        res.type("application/sdp").send(sdp);
    } catch (error) {
        console.error("Session creation error:", error);
        res.status(500).json({ error: "Failed to create session" });
    }
});

// Endpoint to get caregiver info
app.get("/caregiver", (req, res) => {
    res.json({
        name: CAREGIVER_NAME,
        phone: CAREGIVER_PHONE
    });
});

// Serve the main page
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Home Companion server running on port ${PORT}`);
    console.log(`Caregiver: ${CAREGIVER_NAME} (${CAREGIVER_PHONE})`);
});
