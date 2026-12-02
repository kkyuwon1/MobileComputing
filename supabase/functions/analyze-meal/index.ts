// 음식 사진 → 음식별 이름·양·kcal 어림값. 앱의 '사진으로 기록'이 부른다.
//
// Google Gemini API의 무료 구간을 쓴다. 키는 Edge Function Secrets의 GEMINI_API_KEY에만 둔다(앱에 넣지 않는다).
// 무료 구간에서는 보낸 사진이 Google 서비스 개선에 쓰일 수 있다.
//
// 로그인한 사용자만 부를 수 있다. 플랫폼의 JWT 검사는 공개 키만 보낸 요청도 통과시키므로,
// withSupabase({ auth: 'user' })로 함수 안에서 한 번 더 사용자 토큰을 확인한다(CORS도 여기서 처리된다).
//
// 요청: POST { image: base64 문자열, mimeType: 'image/jpeg' }
// 응답: 200 { items: [{ name, amount, kcal }], note }
//       400 bad_request · 429 quota(무료 사용량 초과) · 500 not_configured(키 없음) · 502 upstream/unreadable

import { withSupabase } from 'npm:@supabase/server@1';

const MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite';
const MAX_IMAGE_CHARS = 4_000_000; // base64로 약 3MB. 앱은 1024px로 줄여 보내므로 보통 200KB 안팎이다
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const INSTRUCTION = `너는 음식 사진을 보고 열량을 어림하는 영양 도우미다.
- 사진에 보이는 음식을 하나씩 나눠 적는다. 밥, 국, 반찬, 음료는 각각 따로 적는다. 소스·양념은 따로 적지 않는다.
- name은 한국에서 흔히 부르는 음식 이름(한국어)으로 적는다.
- amount는 사진에 보이는 양을 '1공기', '1/2그릇', '3조각', '1잔'처럼 짧게 적는다.
- kcal은 그 양 기준의 열량을 정수로 어림한다. 한국 음식은 식약처 식품영양성분 DB의 흔한 1인분 값을 기준으로 삼고, 사진 속 양에 맞춰 늘리거나 줄인다.
- 확실하지 않아도 가장 그럴듯한 값을 고르고, 꼭 알려야 할 점이 있을 때만 note에 해요체 짧은 한 문장(30자 안쪽)으로 적는다(예: '양이 잘 안 보여서 1인분으로 쳤어요.'). 그 밖에는 note를 빈 문자열로 둔다.
- 음식이 보이지 않으면 items를 비우고 note에 '음식이 보이지 않아요.'라고 적는다.`;

const SCHEMA = {
    type: 'object',
    properties: {
        items: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    name: { type: 'string', description: '음식 이름(한국어)' },
                    amount: { type: 'string', description: "사진 속 양. 예: '1공기', '1/2그릇', '3조각'" },
                    kcal: { type: 'integer', description: '그 양의 열량(kcal)' },
                },
                required: ['name', 'amount', 'kcal'],
            },
        },
        note: { type: 'string', description: '헷갈린 점이나 안내 한 문장. 없으면 빈 문자열' },
    },
    required: ['items', 'note'],
};

const json = (body: unknown, status = 200) => Response.json(body, { status });

export default {
    fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
        if (!ctx.userClaims) return json({ error: 'unauthorized' }, 401);
        if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

        const key = Deno.env.get('GEMINI_API_KEY');
        if (!key) return json({ error: 'not_configured' }, 500);

        let body: { image?: unknown; mimeType?: unknown };
        try {
            body = await req.json();
        } catch {
            return json({ error: 'bad_request' }, 400);
        }
        const image = body?.image;
        const mimeType = body?.mimeType ?? 'image/jpeg';
        if (typeof image !== 'string' || !image || image.length > MAX_IMAGE_CHARS || typeof mimeType !== 'string' || !IMAGE_TYPES.includes(mimeType)) {
            return json({ error: 'bad_request' }, 400);
        }

        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({
                system_instruction: { parts: [{ text: INSTRUCTION }] },
                // 사진이 한 장일 때는 글을 사진보다 앞에 두라고 문서가 권한다
                contents: [{ role: 'user', parts: [{ text: '이 사진의 음식과 열량을 알려 줘.' }, { inline_data: { mime_type: mimeType, data: image } }] }],
                generationConfig: { responseMimeType: 'application/json', responseJsonSchema: SCHEMA },
            }),
        });
        if (res.status === 429) return json({ error: 'quota' }, 429);
        if (!res.ok) {
            console.error('gemini error', res.status, (await res.text()).slice(0, 500));
            return json({ error: 'upstream' }, 502);
        }

        const data = await res.json();
        const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
        try {
            const parsed = JSON.parse(text);
            return json({ items: Array.isArray(parsed?.items) ? parsed.items : [], note: String(parsed?.note ?? '') });
        } catch {
            console.error('unreadable gemini output', text.slice(0, 500));
            return json({ error: 'unreadable' }, 502);
        }
    }),
};
