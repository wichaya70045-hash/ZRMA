import { GoogleGenAI } from '@google/genai';
import { resolveServerApiKey } from './crypto';
import type {
  Thread,
  VerificationMode,
  VerificationResult,
  VerificationSource,
  VerificationVerdict,
} from '@/types';

const VERDICT_LABELS: Record<VerificationVerdict, string> = {
  corroborated: 'มีหลายแหล่งข่าวยืนยันสอดคล้องกัน',
  partially_verified: 'ยืนยันได้บางส่วน ควรตรวจสอบเพิ่มเติม',
  unverified: 'ยังไม่พบแหล่งข่าวอ้างอิงที่ยืนยันชัดเจน',
  disputed: 'พบข้อมูลขัดแย้งจากแหล่งข่าวอื่น',
  opinion_or_discussion: 'โพสต์ความคิดเห็น / พูดคุยทั่วไป',
};

const VALID_VERDICTS = new Set<VerificationVerdict>([
  'corroborated',
  'partially_verified',
  'unverified',
  'disputed',
  'opinion_or_discussion',
]);

// Short-TTL in-memory cache per threadId + mode to save API quota on repeated clicks
const CACHE_TTL_MS = 5 * 60 * 1000;
const verificationCache = new Map<string, { expiresAt: number; result: VerificationResult }>();

function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return 'web';
  }
}

function buildSearchQuery(title: string, content: string): string {
  const cleanedTitle = title
    .replace(/^\[[^\]]+\]\s*/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[^\p{L}\p{N}\s\-/.]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleanedTitle.length >= 12) {
    return cleanedTitle.slice(0, 110);
  }

  const combined = `${cleanedTitle} ${content}`
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[^\p{L}\p{N}\s\-/.]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return combined.slice(0, 110) || title.slice(0, 100);
}

async function fetchWithTimeout(url: string, timeoutMs = 12000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSerpApiSources(query: string, apiKey: string): Promise<VerificationSource[]> {
  const sources: VerificationSource[] = [];
  const seenUrls = new Set<string>();

  const pushSource = (src: VerificationSource) => {
    const key = src.url.toLowerCase();
    if (seenUrls.has(key)) return;
    seenUrls.add(key);
    sources.push(src);
  };

  const newsUrl =
    `https://serpapi.com/search.json?engine=google_news&q=${encodeURIComponent(query)}` +
    `&hl=th&gl=th&api_key=${encodeURIComponent(apiKey)}`;

  const webUrl =
    `https://serpapi.com/search.json?engine=google&q=${encodeURIComponent(query)}` +
    `&hl=th&gl=th&num=8&api_key=${encodeURIComponent(apiKey)}`;

  const [newsRes, webRes] = await Promise.allSettled([
    fetchWithTimeout(newsUrl, 12000).then((r) => (r.ok ? r.json() : null)),
    fetchWithTimeout(webUrl, 12000).then((r) => (r.ok ? r.json() : null)),
  ]);

  if (newsRes.status === 'fulfilled' && newsRes.value?.news_results) {
    for (const item of newsRes.value.news_results.slice(0, 10)) {
      const link = safeHttpUrl(item.link);
      if (!link) continue;
      const publisher =
        (typeof item.source === 'string' ? item.source : item.source?.name) || extractDomain(link);
      pushSource({
        title: String(item.title || publisher).trim(),
        url: link,
        source: String(publisher).trim(),
        snippet: item.snippet ? String(item.snippet).trim() : null,
        date: item.date ? String(item.date).trim() : null,
        provider: 'serpapi_news',
      });
    }
  }

  if (webRes.status === 'fulfilled' && webRes.value?.organic_results) {
    for (const item of webRes.value.organic_results.slice(0, 8)) {
      const link = safeHttpUrl(item.link);
      if (!link) continue;
      const publisher = String(item.source || extractDomain(link)).trim();
      pushSource({
        title: String(item.title || publisher).trim(),
        url: link,
        source: publisher,
        snippet: item.snippet ? String(item.snippet).trim() : null,
        date: item.date ? String(item.date).trim() : null,
        provider: 'serpapi_web',
      });
    }
  }

  return sources.slice(0, 12);
}

interface ParsedAiAnalysis {
  verdict: VerificationVerdict;
  confidence: 'high' | 'medium' | 'low';
  summary: string;
  key_findings: string[];
  discrepancies: string[];
  extra_sources: Array<{ title?: string; url?: string; source?: string; snippet?: string }>;
}

function parseAiJson(rawText: string): ParsedAiAnalysis {
  const cleaned = rawText.trim();
  const candidates: string[] = [];

  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }
  candidates.push(cleaned);

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object') {
        const verdict: VerificationVerdict = VALID_VERDICTS.has(parsed.verdict)
          ? parsed.verdict
          : 'partially_verified';
        const confidence: 'high' | 'medium' | 'low' =
          parsed.confidence === 'high' || parsed.confidence === 'low'
            ? parsed.confidence
            : 'medium';

        return {
          verdict,
          confidence,
          summary: String(parsed.summary || '').trim(),
          key_findings: Array.isArray(parsed.key_findings)
            ? parsed.key_findings.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 6)
            : [],
          discrepancies: Array.isArray(parsed.discrepancies)
            ? parsed.discrepancies.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 5)
            : [],
          extra_sources: Array.isArray(parsed.sources) ? parsed.sources : [],
        };
      }
    } catch {
      // try next candidate
    }
  }

  return {
    verdict: 'partially_verified',
    confidence: 'medium',
    summary: cleaned.slice(0, 800) || 'ไม่สามารถสรุปผลการตรวจสอบได้ กรุณาตรวจสอบจากแหล่งข่าวอ้างอิงด้านล่างโดยตรง',
    key_findings: [],
    discrepancies: [],
    extra_sources: [],
  };
}

function extractGroundingFromInteraction(interaction: any): {
  queries: string[];
  citations: VerificationSource[];
} {
  const queries: string[] = [];
  const citations: VerificationSource[] = [];
  const seenUrls = new Set<string>();

  for (const step of interaction?.steps || []) {
    if (step.type === 'google_search_call' && Array.isArray(step.arguments?.queries)) {
      for (const q of step.arguments.queries) {
        if (typeof q === 'string' && q.trim() && !queries.includes(q.trim())) {
          queries.push(q.trim());
        }
      }
    }

    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block.type === 'text' && Array.isArray(block.annotations)) {
          const fullText = typeof block.text === 'string' ? block.text : '';
          for (const ann of block.annotations) {
            if (ann?.type !== 'url_citation') continue;
            const url = safeHttpUrl(ann.url);
            if (!url || seenUrls.has(url)) continue;
            seenUrls.add(url);

            const startIdx = Number(ann.start_index ?? ann.startIndex ?? -1);
            const endIdx = Number(ann.end_index ?? ann.endIndex ?? -1);
            let citedSnippet: string | null = null;
            if (startIdx >= 0 && endIdx > startIdx && endIdx <= fullText.length) {
              const rawSeg = fullText.slice(startIdx, endIdx).replace(/[{}"[\]]/g, '').trim();
              if (rawSeg.length >= 15) {
                citedSnippet = rawSeg.slice(0, 180);
              }
            }

            const title = String(ann.title || extractDomain(url)).trim();
            citations.push({
              title,
              url,
              source: title.includes('.') ? title : extractDomain(url),
              snippet: citedSnippet,
              date: null,
              provider: 'google_ai',
            });
          }
        }
      }
    }
  }

  return { queries, citations };
}

export async function verifyThreadReferences(
  thread: Pick<Thread, 'id' | 'title' | 'content' | 'category' | 'source_url'>,
  mode: VerificationMode,
  options?: { forceRefresh?: boolean }
): Promise<VerificationResult> {
  const cacheKey = `${thread.id}:${mode}`;
  if (!options?.forceRefresh) {
    const cached = verificationCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
  }

  const googleApiKey = resolveServerApiKey('GOOGLE_API_KEY_ENC', 'GOOGLE_API_KEY');
  if (!googleApiKey) {
    throw new Error('ยังไม่ได้ตั้งค่า Google API Key ที่เข้ารหัสบนเซิร์ฟเวอร์');
  }

  const providersUsed: string[] = ['Google Gemini AI + Search'];
  const searchQuery = buildSearchQuery(thread.title, thread.content || '');
  let serpSources: VerificationSource[] = [];

  if (mode === 'deep') {
    const serpApiKey = resolveServerApiKey('SERPAPI_KEY_ENC', 'SERPAPI_API_KEY');
    if (serpApiKey) {
      serpSources = await fetchSerpApiSources(searchQuery, serpApiKey);
      if (serpSources.length > 0) {
        providersUsed.push('SerpApi (Google News & Web)');
      }
    }
  }

  const serpContextBlock =
    mode === 'deep' && serpSources.length > 0
      ? `\n\nข้อมูลข่าวและแหล่งอ้างอิงเพิ่มเติมที่รวบรวมจาก SerpApi (${serpSources.length} แหล่ง):\n` +
        serpSources
          .map(
            (s, i) =>
              `[${i + 1}] แหล่งข่าว: ${s.source}${s.date ? ` (${s.date})` : ''}\nหัวข้อ: ${s.title}\nลิงก์: ${s.url}\nเนื้อหาโดยย่อ: ${s.snippet || '-'}`
          )
          .join('\n\n')
      : '';

  const modeInstruction =
    mode === 'deep'
      ? `คุณอยู่ในโหมด "ตรวจสอบเชิงลึก (Deep Fact-Check)":
- ใช้ทั้งเครื่องมือ Google Search และเปรียบเทียบกับรายการข่าวจากหลายสำนักข่าวที่แนบมาจาก SerpApi ด้านล่างอย่างละเอียด
- วิเคราะห์ความสอดคล้องของข้อเท็จจริงจากหลายแหล่งข่าว, จุดที่ตรงกัน, จุดที่ขัดแย้งหรือขาดบริบท, และความน่าเชื่อถือของข้อกล่าวอ้างในโพสต์
- ระบุข้อค้นพบสำคัญ (key_findings) 3-5 ข้อ และข้อสังเกตหรือข้อมูลที่ขัดแย้ง/ควรระวัง (discrepancies) หากมี`
      : `คุณอยู่ในโหมด "ตรวจสอบอ้างอิง (Quick Reference Check)":
- ใช้เครื่องมือ Google Search ค้นหาข่าวหรือข้อมูลที่คล้ายกันจากหลายแหล่งข่าวที่น่าเชื่อถือเพื่อให้ผู้อ่านตรวจสอบและเปรียบเทียบได้
- สรุปภาพรวมสั้นกระชับ ชัดเจน และตรงไปตรงมาเป็นภาษาไทย`;

  const prompt = `คุณคือผู้เชี่ยวชาญด้านการตรวจสอบข้อเท็จจริงและเทียบเคียงแหล่งข่าว (Fact-Checker & News Cross-Referencer)
${modeInstruction}

รายละเอียดโพสต์ที่ต้องการตรวจสอบ:
- หมวดหมู่: z/${thread.category}
- หัวข้อ: ${thread.title}
- เนื้อหา: ${(thread.content || '(ไม่มีเนื้อหาเพิ่มเติม)').slice(0, 1500)}
- ลิงก์อ้างอิงต้นทางในโพสต์: ${thread.source_url || '(ไม่ได้ระบุ)'}${serpContextBlock}

ตอบกลับเป็น JSON object เท่านั้น (ไม่ต้องมีคำอธิบายนอก JSON) ตามรูปแบบนี้:
{
  "verdict": "corroborated" | "partially_verified" | "unverified" | "disputed" | "opinion_or_discussion",
  "confidence": "high" | "medium" | "low",
  "summary": "สรุปผลการตรวจสอบและเปรียบเทียบกับแหล่งข่าวต่างๆ เป็นภาษาไทย 2-4 ประโยค",
  "key_findings": ["ข้อเท็จจริงหรือข้อมูลที่พบจากแหล่งข่าวอ้างอิง 1", "ข้อเท็จจริงที่พบ 2"],
  "discrepancies": ["ข้อสังเกต ข้อมูลที่ไม่ตรงกัน หรือสิ่งที่ควรตรวจสอบเพิ่ม (ถ้าไม่มีให้เป็น array ว่าง)"]
}`;

  const ai = new GoogleGenAI({ apiKey: googleApiKey });

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: prompt,
    tools: [{ type: 'google_search' }],
    store: false,
  });

  const outputText = interaction.output_text || '';
  const analysis = parseAiJson(outputText);
  const { queries, citations } = extractGroundingFromInteraction(interaction);

  // Merge & deduplicate sources:
  // In deep mode, prioritize rich SerpApi direct news links first, then add Google Search grounding citations.
  // In standard mode, include Google Search grounding citations + any valid AI-cited URLs.
  const mergedSources: VerificationSource[] = [];
  const seenUrls = new Set<string>();
  const addUnique = (s: VerificationSource) => {
    const key = s.url.toLowerCase();
    if (seenUrls.has(key)) return;
    seenUrls.add(key);
    mergedSources.push(s);
  };

  for (const s of serpSources) addUnique(s);
  for (const c of citations) addUnique(c);

  for (const extra of analysis.extra_sources) {
    const url = safeHttpUrl(extra?.url);
    if (!url) continue;
    addUnique({
      title: String(extra.title || extractDomain(url)).trim(),
      url,
      source: String(extra.source || extractDomain(url)).trim(),
      snippet: extra.snippet ? String(extra.snippet).trim() : null,
      date: null,
      provider: 'google_ai',
    });
  }

  const allQueries = Array.from(new Set([searchQuery, ...queries])).slice(0, 6);

  const result: VerificationResult = {
    mode,
    verdict: analysis.verdict,
    verdict_label: VERDICT_LABELS[analysis.verdict],
    confidence: analysis.confidence,
    summary: analysis.summary,
    key_findings: analysis.key_findings,
    discrepancies: analysis.discrepancies,
    search_queries: allQueries,
    sources: mergedSources.slice(0, mode === 'deep' ? 14 : 8),
    providers_used: providersUsed,
    checked_at: new Date().toISOString(),
  };

  verificationCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    result,
  });

  return result;
}
