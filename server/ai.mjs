// HISOBON AI yordamchisi (Claude). Raqamlarni Claude o'zi hisoblamaydi: u HISOBON tahlil vositalarini
// (MCP bilan bir xil: get_report, profit_and_loss, compare_stores, ...) chaqiradi va natijani izohlaydi.
// Kalit: hisob sozlamasida (shifrlangan) yoki serverning ANTHROPIC_API_KEY muhit o'zgaruvchisi.
import Anthropic from '@anthropic-ai/sdk';
import { betaTool } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { makeCipher } from './secret.mjs';

const MODEL = 'claude-opus-5-5';

export function registerAi({ db, route, fail, now, dataDir, tools, dataset }) {
  db.exec(`CREATE TABLE IF NOT EXISTS ai_settings (account_id TEXT PRIMARY KEY, key_enc TEXT, updated_at INTEGER);`);
  const { enc, dec } = makeCipher(dataDir);
  const accountKey = (accId) => {
    const row = db.prepare('SELECT key_enc FROM ai_settings WHERE account_id = ?').get(accId);
    return row ? dec(row.key_enc).key || null : null;
  };
  const keyFor = (accId) => accountKey(accId) || process.env.ANTHROPIC_API_KEY || null;
  const needBiz = (ctx) => { if (ctx.acc.type !== 'biz') fail(403, "Faqat do'kon hisobi uchun"); };

  route('GET', '/api/ai/status', (b, ctx) => {
    const own = !!accountKey(ctx.acc.id);
    return { configured: own || !!process.env.ANTHROPIC_API_KEY, source: own ? 'account' : process.env.ANTHROPIC_API_KEY ? 'server' : null, model: MODEL };
  }, true);
  route('POST', '/api/ai/key', (b, ctx) => {
    needBiz(ctx);
    const key = String(b.apiKey || '').trim();
    if (!key) { db.prepare('DELETE FROM ai_settings WHERE account_id = ?').run(ctx.acc.id); return { ok: true, configured: !!process.env.ANTHROPIC_API_KEY }; }
    if (!/^sk-ant-[\w-]{20,}$/.test(key)) fail(400, "Anthropic API kaliti sk-ant- bilan boshlanadi");
    db.prepare('INSERT OR REPLACE INTO ai_settings (account_id, key_enc, updated_at) VALUES (?, ?, ?)').run(ctx.acc.id, enc({ key }), now());
    return { ok: true, configured: true };
  }, true);

  route('POST', '/api/ai/ask', async (b, ctx) => {
    needBiz(ctx);
    const apiKey = keyFor(ctx.acc.id);
    if (!apiKey) fail(400, "Claude ulanmagan: Integratsiyalar → API va MCP bo'limida Anthropic API kalitini kiriting");
    const history = (Array.isArray(b.messages) ? b.messages : []).slice(-12)
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
    if (!history.length || history[history.length - 1].role !== 'user') fail(400, 'Savol kerak');

    const ds = dataset(ctx.acc.id);
    const defaults = { period: b.period || '30d', store: b.store && b.store !== 'all' ? b.store : undefined };
    const used = [];
    const runnable = tools.map((t) => betaTool({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      run: async (args) => {
        used.push(t.name);
        try {
          const a = { ...args };
          if (!a.period && !a.from && !a.to) a.period = defaults.period;
          if (!a.store && defaults.store && t.inputSchema.properties?.store) a.store = defaults.store;
          return JSON.stringify(t.run(ds, a));
        } catch (e) {
          return JSON.stringify({ error: e.message });
        }
      },
    }));
    const today = new Date(now());
    const system = [
      "Siz HISOBON platformasining AI tahlilchisisiz. Do'kon egasiga savdo, foyda-zarar, filiallar, mahsulotlar va zaxira bo'yicha javob berasiz.",
      "Har bir raqamni faqat vositalar natijasidan oling. Raqamni o'zingiz taxmin qilmang; vositada yo'q ma'lumotni yo'q deb ayting.",
      "Hisob-kitobni vositalar bajaradi (tushum, tannarx, foyda, marja). Kerak bo'lsa bir nechta vositani chaqiring.",
      "Javobni o'zbek tilida (lotin), qisqa va aniq yozing: avval asosiy xulosa, keyin muhim raqamlar (so'mda, minglik ajratgich bilan), oxirida 1-3 ta amaliy tavsiya.",
      "Agar ma'lumot sifati past yoki tannarx taxminiy bo'lsa, buni ochiq ayting.",
      `Kompaniya: ${ds.company || '—'}. Filiallar: ${ds.stores.map((s) => s.name).join(', ')}. Bugungi sana: ${today.toISOString().slice(0, 10)}.`,
      `Foydalanuvchi ekranda tanlagan davr: ${defaults.period}${defaults.store ? `, filial: ${defaults.store}` : ', barcha filiallar'} — savolda boshqacha aytilmasa shundan foydalaning.`,
    ].join('\n');

    const client = new Anthropic({ apiKey, maxRetries: 2 });
    let final;
    try {
      final = await client.beta.messages.toolRunner({
        model: MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium' },
        max_iterations: 8,
        system,
        tools: runnable,
        messages: history,
      });
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) fail(400, "Anthropic API kaliti noto'g'ri yoki bekor qilingan");
      if (e instanceof Anthropic.PermissionDeniedError) fail(400, "Bu API kalitiga Claude modelidan foydalanishga ruxsat yo'q");
      if (e instanceof Anthropic.RateLimitError) fail(429, "Claude so'rovlar chegarasiga yetildi — birozdan keyin urinib ko'ring");
      if (e instanceof Anthropic.APIConnectionError) fail(502, "Claude bilan aloqa yo'q (internetni tekshiring)");
      if (e instanceof Anthropic.APIError) fail(502, `Claude xatosi (${e.status}): ${e.message}`);
      throw e;
    }
    if (final.stop_reason === 'refusal') return { answer: "Kechirasiz, bu savolga javob bera olmayman. Savolni boshqacha tarzda bering.", tools: used, refused: true };
    const answer = final.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
    return { answer: answer || "Javob olinmadi — savolni aniqlashtiring.", tools: [...new Set(used)], model: final.model, usage: final.usage ? { input: final.usage.input_tokens, output: final.usage.output_tokens } : undefined, truncated: final.stop_reason === 'max_tokens' };
  }, true);
}
