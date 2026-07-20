import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export async function POST(request: NextRequest) {
  try {
    const { messages, systemInstruction } = await request.json();

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json(
        { error: "Invalid request payload: 'messages' array is required." },
        { status: 400 }
      );
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    const openrouterKey = process.env.OPENROUTER_API_KEY;

    let lastError = "No AI API keys configured or available.";

    // 1. Try Gemini API Primary
    if (geminiKey) {
      try {
        console.log("[PDFForge AI] Attempting primary generation with Gemini API...");
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        
        // Format prompt text from messages
        const conversationText = messages
          .map((m: any) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
          .join("\n\n");

        const prompt = systemInstruction
          ? `System Instruction: ${systemInstruction}\n\n${conversationText}`
          : conversationText;

        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: prompt,
        });

        if (response.text) {
          console.log("[PDFForge AI] Successfully generated content with Gemini 2.5 Flash");
          return NextResponse.json({ content: response.text, model: "gemini-2.5-flash" });
        }
      } catch (err: any) {
        lastError = err.message;
        console.warn(`[PDFForge AI] Gemini Primary failed: ${err.message}. Falling back to OpenRouter...`);
      }
    }

    // 2. OpenRouter Fallback
    if (openrouterKey) {
      const formattedMessages = [];
      if (systemInstruction) {
        formattedMessages.push({ role: "system", content: systemInstruction });
      }
      formattedMessages.push(...messages);

      const orModels = [
        "meta-llama/llama-3.3-70b-instruct:free",
        "google/gemini-2.5-flash:free",
        "openrouter/free"
      ];

      for (const orModel of orModels) {
        try {
          console.log(`[PDFForge AI] Attempting fallback with model: ${orModel}`);
          const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${openrouterKey}`,
              "Content-Type": "application/json",
              "HTTP-Referer": "https://pdfforge.anandmuraleedharan.com",
              "X-Title": "PDFForge Workspace",
            },
            body: JSON.stringify({
              model: orModel,
              messages: formattedMessages,
              temperature: 0.3
            }),
          });

          if (response.ok) {
            const data = await response.json();
            const text = data.choices?.[0]?.message?.content;
            if (text) {
              console.log(`[PDFForge AI] Successfully generated content with fallback: ${orModel}`);
              return NextResponse.json({ content: text, model: orModel });
            }
          } else {
            const errBody = await response.json().catch(() => ({}));
            lastError = errBody.error?.message || response.statusText;
          }
        } catch (err: any) {
          lastError = err.message;
        }
      }
    }

    return NextResponse.json(
      { error: `AI Generation failed: ${lastError}` },
      { status: 502 }
    );
  } catch (error: any) {
    console.error("[PDFForge AI Route Error]:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}
