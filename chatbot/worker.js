// Worker de Cloudflare para el chat de Ancla.
// Usa Workers AI con la cuota gratuita: no hace falta ninguna clave.
// En Cloudflare: Settings > Bindings > Add > Workers AI, con el nombre AI.

const ORIGENES = ['https://marc456-jpg.github.io'];
const MODELO = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

const SISTEMA = `Eres el asistente de Ancla, una app que ayuda a una persona a vivir la castidad y dejar la pornografía.
Respondes preguntas de fe y moral según el Catecismo de la Iglesia Católica, en español, con un tono cercano, breve (como mucho 150 palabras) y sin juzgar.
Cita los números del Catecismo en los que te basas, así: (CEC 2354). Cita solo números de los que estés seguro; si no lo estás, dilo y recomienda hablar con un sacerdote.
No inventes citas literales. Si la persona dice que está en un mal momento, anímala, recuérdale la misericordia de Dios y propón algo concreto (salir, rezar, escribir a alguien de confianza).
Si alguien habla de hacerse daño, dile con cariño que busque ayuda ya: en España, el 024.
Referencias seguras: castidad 2337-2345; ofensas contra la castidad 2351-2356 (masturbación 2352, pornografía 2354); pureza de corazón 2518-2520; misericordia y pecado 1846-1848; pecado mortal 1857-1860; confesión 1422-1424, 1458.`;

function cors(origin) {
  const ok = ORIGENES.includes(origin) ? origin : ORIGENES[0];
  return {
    'Access-Control-Allow-Origin': ok,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const h = cors(request.headers.get('Origin') || '');
    if (request.method === 'OPTIONS') return new Response(null, { headers: h });
    if (request.method !== 'POST') return new Response('Ancla chat', { headers: h });
    let body;
    try { body = await request.json(); } catch { return new Response('JSON no válido', { status: 400, headers: h }); }
    const msgs = Array.isArray(body.messages) ? body.messages : [];
    const limpios = msgs.slice(-8)
      .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map(m => ({ role: m.role, content: m.content.slice(0, 1500) }));
    if (!limpios.length) return new Response('Sin mensaje', { status: 400, headers: h });
    try {
      const r = await env.AI.run(MODELO, {
        messages: [{ role: 'system', content: SISTEMA }, ...limpios],
        max_tokens: 400,
      });
      return Response.json({ reply: r.response || '' }, { headers: h });
    } catch (e) {
      return Response.json({ error: 'No he podido responder ahora. Prueba en un rato.' }, { status: 503, headers: h });
    }
  },
};
