import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { history, userId } = req.body;
  if (!userId) return res.status(401).json({ error: 'Увійдіть через Google, щоб писати в чат' });

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error || !profile) return res.status(404).json({ error: 'Профіль не знайдено' });

  const today = new Date().toISOString().split('T')[0];
  let count = profile.messages_today;
  if (profile.last_reset !== today) count = 0;

  if (!profile.is_pro && count >= 5) {
    return res.status(403).json({ 
      limitReached: true, 
      error: 'Ваш денний ліміт (5 запитів) вичерпано. Оформіть PRO-підписку!' 
    });
  }

  try {
    const host = ['generativelanguage', 'googleapis', 'com'].join('.');
    const endpoint = ['https:/', host, 'v1beta', 'models', 'gemini-2.5-flash:generateContent?key='].join('/') + process.env.GEMINI_API_KEY;
    
    const aiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: history })
    });
    const aiData = await aiRes.json();

    await supabase
      .from('profiles')
      .update({ messages_today: count + 1, last_reset: today })
      .eq('id', userId);

    res.status(200).json(aiData);
  } catch (e) {
    res.status(500).json({ error: 'Помилка генерації відповіді' });
  }
}
