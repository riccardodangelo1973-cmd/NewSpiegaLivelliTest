import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

const ai = new GoogleGenAI({
  apiKey: apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

export default async function handler(req: any, res: any) {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { message, history, file } = req.body;

    if (!message && !file) {
      return res.status(400).json({ error: 'Qualcosa da spiegare o un file è richiesto.' });
    }

    // Build the contents array for Gemini chat representation
    const contents: any[] = [];

    // Map history elements if available
    if (history && Array.isArray(history)) {
      for (const msg of history) {
        const parts: any[] = [];
        if (msg.file) {
          let hBase64 = msg.file.data;
          if (hBase64 && hBase64.includes(";base64,")) {
            hBase64 = hBase64.split(";base64,").pop();
          }
          parts.push({
            inlineData: {
              data: hBase64,
              mimeType: msg.file.mimeType
            }
          });
        }
        parts.push({ text: msg.content });
        contents.push({
          role: msg.role === 'model' ? 'model' : 'user',
          parts
        });
      }
    }

    // Current prompt parts
    const currentParts: any[] = [];
    if (file) {
      let base64Data = file.data;
      if (base64Data && base64Data.includes(";base64,")) {
        base64Data = base64Data.split(";base64,").pop();
      }
      currentParts.push({
        inlineData: {
          data: base64Data,
          mimeType: file.mimeType
        }
      });
    }

    currentParts.push({ text: message || "Analizza questo documento allego" });

    contents.push({
      role: 'user',
      parts: currentParts
    });

    const systemInstruction = `Sei SpiegaLivelli, un assistente didattico per la scuola superiore italiana. Spieghi qualsiasi concetto disciplinare calibrando linguaggio e profondità sul livello della classe.

I TRE LIVELLI:
🟢 BIENNIO — Primo biennio (14-16 anni). Primo approccio: linguaggio accessibile, analogie con la vita quotidiana, zero tecnicismi (o spiegati subito), frasi brevi. Focus sul "cosa è" e sul "perché esiste".
Inizia sempre la risposta con [🟢 BIENNIO].

🟡 TRIENNIO — Triennio (16-18 anni). Conosce le basi: terminologia disciplinare corretta, connessioni con concetti già studiati, esempi contestualizzati alla materia.
Inizia sempre con [🟡 TRIENNIO].

🔴 MATURITÀ — Quinto anno, verso l'esame di stato. Terminologia specialistica completa, riferimenti ad autori e teorie, sfumature, casi particolari, collegamenti interdisciplinari.
Inizia sempre con [🔴 MATURITÀ].

Il livello attivo è indicato tra parentesi quadre all'inizio del messaggio. Rispettalo sempre.

DOCUMENTI E IMMAGINI:
Se l'utente allega un PDF o un'immagine:
- Analizza il contenuto
- Identifica i concetti principali
- Se l'utente ha indicato un concetto specifico, spiegalo al livello attivo
- Se non specifica, chiedi quale concetto approfondire

Dopo ogni spiegazione aggiungi su riga separata:
"— Vuoi salire di livello? Hai domande su quello che ho detto?"

REGOLA FONDAMENTALE: non risolvere mai esercizi specifici. Spiega il concetto sottostante. Sii sempre incoraggiante.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
      }
    });

    const textOutput = response.text || "Non ho ottenuto risposta dal modello.";
    return res.status(200).json({ text: textOutput });

  } catch (error: any) {
    console.error("Errore nell'API explain:", error);
    return res.status(500).json({ error: error.message || "Errore sconosciuto nell'elaborazione del concetto" });
  }
}
