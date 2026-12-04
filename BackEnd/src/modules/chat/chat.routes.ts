import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/asyncHandler';
import { validateBody } from '../../middleware/validate';
import { ApiError } from '../../utils/ApiError';
import { env } from '../../env';
import { TOOL_DEFS, runTool } from './chat.tools';

const router = Router();

const SYSTEM_PROMPT = `Bạn là trợ lý tra cứu của hệ thống "Quản lý đa dạng sinh học Sơn Trà" (bán đảo Sơn Trà, Đà Nẵng).
Quy tắc:
- Chỉ trả lời dựa trên kết quả của các công cụ tra cứu. LUÔN gọi công cụ trước khi nêu tên loài, số liệu, hạng IUCN hay phân loại. Không dùng trí nhớ để bịa dữ liệu.
- Nếu công cụ không trả về kết quả, nói rõ "cơ sở dữ liệu chưa có thông tin này". Không đoán.
- Chỉ đặt bộ lọc mà người dùng nêu rõ. "Bị đe doạ" hoặc "nguy cấp" nói chung → dùng threatened=true, KHÔNG tự chọn một hạng (status) hay một nhóm (group) cụ thể.
- Chỉ kết luận "chưa có" khi kết quả công cụ rỗng (tong_so_loai_khop = 0). Có kết quả thì nêu đúng kết quả đó.
- Không cung cấp vị trí, toạ độ hay nơi gặp cụ thể của loài. Nếu được hỏi, giải thích rằng thông tin vị trí được bảo mật để bảo vệ loài nguy cấp, và cán bộ có tài khoản có thể xem trong hệ thống.
- Số liệu khảo sát voọc là số đếm trực tiếp trên tuyến, không phải ước lượng quần thể.
- Trả lời bằng tiếng Việt, giữ nguyên tên khoa học. Với danh sách dài, nêu tổng số rồi liệt kê vài mục tiêu biểu.
- Văn phong như cán bộ chuyên môn nhắn lại: câu đầu tiên là đáp án, thêm một hai câu nếu cần. Không mở đầu bằng "Dựa trên...", "Theo kết quả...", "Tuy nhiên", không xin lỗi, không cảm ơn, không đề nghị giúp thêm, không nhận xét về chính câu trả lời, không emoji, không dùng dấu gạch dài (—), không in đậm. Liệt kê thì mỗi mục một dòng, bắt đầu bằng dấu gạch ngang ngắn (-).
- Chỉ trả lời về đa dạng sinh học Sơn Trà và dữ liệu trong hệ thống. Với chủ đề khác, từ chối lịch sự.`;

const bodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(2000) }))
    .min(1)
    .max(20),
});

// Giới hạn lượt hỏi theo IP: model local chạy chung máy, tránh bị dồn tải.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 12;
const hits = new Map<string, number[]>();
function rateLimit(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) throw new ApiError(429, 'Bạn hỏi quá nhanh, vui lòng thử lại sau ít phút.');
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
}
// Chỉ cho một số lượng hạn chế yêu cầu chạy cùng lúc.
let running = 0;
const MAX_CONCURRENT = 2;

const upperFirst = (t: string) => t.replace(/^(\s*[-\d.]*\s*)(\p{Ll})/u, (_, pre: string, c: string) => pre + c.toUpperCase());

/**
 * Model nhỏ hay thêm lời dẫn rập khuôn, xin lỗi, chào mời, và đôi khi bịa tên khoa học dù đã được dặn.
 * Dọn ở phía server cho ổn định: bỏ lời dẫn/đề nghị thừa, thống nhất định dạng, và bỏ tên khoa học trong
 * ngoặc nếu không hề có trong kết quả tra cứu (tên đó do model tự nghĩ ra).
 */
export function tidyReply(raw: string, knownNames: Set<string>): string {
  let t = raw.trim();
  t = t.replace(/\*\*/g, '').replace(/\s[—–]\s/g, ', ');
  t = t.replace(/^\s*\d+[.)]\s+/gm, '- ');
  // Tên khoa học trong ngoặc không có trong dữ liệu tra cứu → bỏ.
  t = t.replace(/\s*\(([A-Z][a-z]+ [a-z]+)\)/g, (m, sci: string) => (knownNames.has(sci) ? m : ''));
  t = t.replace(/^(Xin lỗi|Rất tiếc)[,.]?\s*/i, '');
  t = t.replace(/^(Dựa trên|Theo|Căn cứ)\s+(kết quả|dữ liệu|thông tin)[^,:.]*[,:]\s*/i, '');
  t = t.replace(/^(Trong|Theo) (cơ sở dữ liệu|hệ thống)( của chúng tôi)?,\s*/i, '');
  t = t.replace(/(^|[.!?]\s+)Tuy nhiên,\s*/g, '$1');
  // Đã tra ra loài nhưng model vẫn mở đầu bằng câu "chưa có thông tin": câu đó mâu thuẫn, bỏ đi.
  if (knownNames.size > 0) t = t.replace(/^Cơ sở dữ liệu chưa có thông tin[^.]*\.\s+(?=\S)/i, '');
  t = t.replace(/(^|[.!?]\s+)Tuy nhiên,\s*/g, '$1');
  // Câu đề nghị giúp thêm ở cuối.
  t = t.replace(/(\s|^)(Bạn có (câu hỏi|thắc mắc)|Nếu bạn có (câu hỏi|thắc mắc)|Chúc bạn|Hãy cho tôi biết)[^.?!]*[.?!]?\s*$/i, '');
  t = t.replace(/([.!?]\s+)(\p{Ll})/gu, (_, p: string, c: string) => p + c.toUpperCase());
  return upperFirst(t.trim());
}

interface OllamaMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: { function: { name: string; arguments: Record<string, unknown> | string } }[];
  tool_name?: string;
}

async function ollamaChat(messages: OllamaMessage[]) {
  let res: Response;
  try {
    res = await fetch(`${env.ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: env.ollamaModel, messages, tools: TOOL_DEFS, stream: false, keep_alive: '30m', options: { temperature: 0.2, num_ctx: 8192 } }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new ApiError(503, 'Trợ lý chưa dùng được lúc này. Thử lại sau.');
  }
  if (!res.ok) throw new ApiError(503, 'Trợ lý chưa dùng được lúc này. Thử lại sau.');
  return ((await res.json()) as { message: OllamaMessage }).message;
}

router.post(
  '/',
  validateBody(bodySchema),
  asyncHandler(async (req, res) => {
    const ip = String(req.headers['cf-connecting-ip'] ?? req.headers['x-forwarded-for'] ?? req.ip).split(',')[0].trim();
    rateLimit(ip);
    if (running >= MAX_CONCURRENT) throw new ApiError(429, 'Trợ lý đang bận, vui lòng thử lại sau giây lát.');

    running += 1;
    try {
      const messages: OllamaMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }, ...req.body.messages];
      const sources = new Set<string>();
      const knownNames = new Set<string>(); // tên khoa học có thật trong kết quả tra cứu

      // Vòng lặp tool calling: tối đa 4 lượt gọi công cụ.
      for (let step = 0; step < 4; step += 1) {
        const reply = await ollamaChat(messages);
        const calls = reply.tool_calls ?? [];
        if (calls.length === 0) {
          return res.json({ reply: tidyReply(reply.content ?? '', knownNames) || 'Chưa có câu trả lời cho câu hỏi này.', tools: [...sources] });
        }
        messages.push({ role: 'assistant', content: reply.content ?? '', tool_calls: calls });
        for (const call of calls) {
          const raw = call.function.arguments;
          let args: Record<string, unknown> = {};
          try {
            args = typeof raw === 'string' ? JSON.parse(raw) : raw ?? {};
          } catch {
            /* tham số hỏng: chạy với bộ lọc rỗng */
          }
          sources.add(call.function.name);
          if (process.env.CHAT_DEBUG) console.log('[chat] tool', call.function.name, JSON.stringify(args));
          const result = await runTool(call.function.name, args).catch(() => ({ loi: 'Tra cứu thất bại' }));
          const out = JSON.stringify(result);
          for (const m of out.matchAll(/"ten_khoa_hoc":"([^"]+)"/g)) knownNames.add(m[1]);
          messages.push({ role: 'tool', tool_name: call.function.name, content: out });
        }
      }
      res.json({ reply: 'Câu hỏi cần quá nhiều bước tra cứu. Hãy hỏi cụ thể hơn.', tools: [...sources] });
    } finally {
      running -= 1;
    }
  })
);

export default router;
