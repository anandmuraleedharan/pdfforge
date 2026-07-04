import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const { messages, systemInstruction } = await request.json();

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json(
        { error: "Invalid request payload: 'messages' array is required." },
        { status: 400 }
      );
    }

    const openrouterKey = process.env.OPENROUTER_API_KEY;
    if (!openrouterKey) {
      return NextResponse.json(
        { error: "OpenRouter API Key is not configured on the server." },
        { status: 500 }
      );
    }

    // Build the payload for OpenRouter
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

    let lastError = "All models failed to generate content.";

    for (const orModel of orModels) {
      try {
        console.log(`[PDFForge AI] Attempting generation with model: ${orModel}`);
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${openrouterKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://anandmuraleedharan.com",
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
            console.log(`[PDFForge AI] Successfully generated content with: ${orModel}`);
            return NextResponse.json({ content: text, model: orModel });
          }
        } else {
          const errBody = await response.json().catch(() => ({}));
          lastError = errBody.error?.message || response.statusText;
          console.warn(`[PDFForge AI] Model ${orModel} failed: ${lastError}`);
        }
      } catch (err: any) {
        lastError = err.message;
        console.error(`[PDFForge AI] Error calling ${orModel}: ${err.message}`);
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
