// Worker de Cloudflare para el chat de Ancla.
// Recibe la pregunta desde la app y se la hace a Magisterium AI, adaptada a la edad y el contexto.
// La clave NO va aquí: en Cloudflare, Settings > Variables and Secrets > Add > Secret,
// con el nombre MAGISTERIUM_API_KEY.

const ORIGENES = ['https://marc456-jpg.github.io'];
const API = 'https://www.magisterium.com/api/v1/chat/completions';

const EDADES = {
  'menos de 14': 'tiene menos de 14 años: usa frases muy sencillas, ejemplos de su día a día y anímale a hablarlo con sus padres o un sacerdote de confianza',
  '14-17': 'es un adolescente de 14 a 17 años: lenguaje cercano y directo, sin tecnicismos',
  '18-24': 'es un joven de 18 a 24 años: tono cercano, puedes profundizar un poco más',
  '25 o más': 'es un adulto: tono cercano y claro',
};
const CONTEXTOS = {
  'estudio': 'estudia',
  'trabajo': 'trabaja',
  'practicante': 'es católico practicante',
  'buscando': 'se está acercando a la fe',
  'alejado': 'está alejado de la fe ahora mismo',
};

function sistema(perfil) {
  const p = perfil && typeof perfil === 'object' ? perfil : {};
  const edad = EDADES[p.edad] || 'es una persona joven';
  const ctx = (Array.isArray(p.contexto) ? p.contexto : []).map(c => CONTEXTOS[c]).filter(Boolean);
  return `Respondes dentro de Ancla, una app que ayuda a jóvenes a vivir la castidad y dejar la pornografía.
La persona que pregunta ${edad}${ctx.length ? ' y ' + ctx.join(', ') : ''}.
Responde siempre en español, según la enseñanza de la Iglesia Católica y sobre todo el Catecismo, citando sus números.
Sé breve (como mucho 150 palabras), cálido, sin juzgar y muy práctico: termina con algo concreto que pueda hacer hoy.
Si la persona dice que está en un mal momento, recuérdale la misericordia de Dios y que una caída no le define.
Si habla de hacerse daño, dile con cariño que pida ayuda ya a un adulto de confianza o llame al 024 (España).`;
}

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': ORIGENES.includes(origin) ? origin : ORIGENES[0],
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
    if (!env.MAGISTERIUM_API_KEY) return Response.json({ error: 'Falta la clave de Magisterium en el Worker.' }, { status: 500, headers: h });

    let body;
    try { body = await request.json(); } catch { return Response.json({ error: 'Petición no válida.' }, { status: 400, headers: h }); }
    const msgs = (Array.isArray(body.messages) ? body.messages : []).slice(-6)
      .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map(m => ({ role: m.role, content: m.content.slice(0, 1500) }));
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return Response.json({ error: 'Escribe una pregunta.' }, { status: 400, headers: h });

    try {
      const r = await fetch(API, {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + env.MAGISTERIUM_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'magisterium-1', stream: false, messages: [{ role: 'system', content: sistema(body.perfil) }, ...msgs] }),
      });
      if (r.status === 429) return Response.json({ error: 'Hoy ya se han hecho muchas preguntas. Prueba mañana.' }, { status: 429, headers: h });
      if (!r.ok) return Response.json({ error: 'Magisterium no ha podido responder ahora. Prueba en un rato.' }, { status: 502, headers: h });
      const d = await r.json();
      const reply = (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
      const citas = (Array.isArray(d.citations) ? d.citations : []).slice(0, 6).map(c => ({
        titulo: c.document_title || '',
        ref: c.document_reference || '',
        url: c.source_url || '',
      }));
      return Response.json({ reply, citas }, { headers: h });
    } catch (e) {
      return Response.json({ error: 'No hay conexión con Magisterium. Prueba en un rato.' }, { status: 502, headers: h });
    }
  },
};
