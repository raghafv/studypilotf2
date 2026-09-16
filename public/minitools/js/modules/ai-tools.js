// js/modules/ai-tools.js — OpenAI-powered text tools

import { store } from '../store.js';
import { toast, escHtml } from '../utils.js';

const AI_PROMPTS = {
  explain:   'Explain this text in simple, clear language:',
  summarize: 'Summarize this text in 2-3 sentences:',
  simplify:  'Rewrite this in much simpler language a 10-year-old could understand:',
  grammar:   'Fix all grammar and spelling errors. Return only the corrected text:',
  reply:     'Generate a professional and friendly reply to this message:',
  bullet:    'Convert this text into clear bullet points:',
};

export async function init() {
  let aiKey = await store.get('aiKey', '');

  // Show masked key if stored
  const keyInput = document.getElementById('aiKey');
  if (keyInput && aiKey) keyInput.value = '••••••••••';

  document.getElementById('aiKeySave')?.addEventListener('click', async () => {
    const val = keyInput?.value?.trim();
    if (val && val !== '••••••••••') {
      await store.set('aiKey', val);
      aiKey = val;
      toast('🔑 API key saved!');
    }
  });

  document.querySelectorAll('.ai-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const text  = document.getElementById('aiInput')?.value.trim();
      const resEl = document.getElementById('aiResult');
      if (!text) { toast('Enter text first!'); return; }

      if (!aiKey) {
        if (resEl) resEl.textContent = '⚠️ Please enter your OpenAI API key in the field above.';
        return;
      }

      const action = btn.dataset.action;
      const prompt = AI_PROMPTS[action];
      if (!prompt) return;

      if (resEl) resEl.textContent = '🤖 Thinking…';
      btn.disabled = true;

      try {
        const resp = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${aiKey}` },
          signal: AbortSignal.timeout(30000),
          body: JSON.stringify({
            model: 'gpt-4.1-mini',
            messages: [{ role: 'user', content: `${prompt}\n\n${text}` }],
            max_tokens: 400,
          }),
        });

        const data = await resp.json();

        if (!resp.ok) {
          const msg = data?.error?.message || `HTTP ${resp.status}`;
          throw new Error(msg);
        }

        const result = data.choices?.[0]?.message?.content?.trim();
        if (resEl) resEl.textContent = result || '(Empty response)';

        const copyBtn = document.getElementById('aiCopy');
        if (copyBtn && result) {
          copyBtn.style.display = 'inline-block';
          copyBtn.onclick = () => navigator.clipboard.writeText(result).then(() => toast('📋 Copied!'));
        }
      } catch (err) {
        if (resEl) {
          resEl.innerHTML = `<span style="color:#e05">⚠️ ${escHtml(err.message)}</span>`;
        }
      } finally {
        btn.disabled = false;
      }
    });
  });
}
