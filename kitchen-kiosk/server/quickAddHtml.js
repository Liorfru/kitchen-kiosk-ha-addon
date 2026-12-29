// Mobile-friendly standalone page at /quick-add so his wife can paste an Instagram Reel
// link + optional caption straight from her phone to the Samsung Tab A7 kitchen dashboard.

export function renderQuickAddPage() {
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>שליחת מתכון למסך המטבח</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      background: #0c1017;
      color: #f1f5f9;
      padding: 20px;
      min-height: 100vh;
    }
    .card {
      max-width: 520px;
      margin: 0 auto;
      background: #141a24;
      border: 1px solid #273247;
      border-radius: 20px;
      padding: 22px;
    }
    h1 { margin: 0 0 6px; font-size: 22px; color: #f59e0b; }
    p.sub { margin: 0 0 18px; color: #94a3b8; font-size: 14px; line-height: 1.5; }
    label { display: block; font-size: 14px; font-weight: 600; margin: 14px 0 6px; color: #cbd5e1; }
    input, textarea {
      width: 100%;
      background: #0c1017;
      border: 1px solid #334155;
      border-radius: 12px;
      color: #f8fafc;
      padding: 12px 14px;
      font-size: 16px;
      font-family: inherit;
    }
    textarea { min-height: 150px; resize: vertical; }
    .tags { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .tag {
      background: #1e293b;
      border: 1px solid #334155;
      color: #cbd5e1;
      border-radius: 999px;
      padding: 8px 14px;
      font-size: 14px;
      cursor: pointer;
    }
    .tag.active { background: #f59e0b; color: #0c1017; border-color: #f59e0b; font-weight: 700; }
    button.submit {
      width: 100%;
      margin-top: 20px;
      background: #f59e0b;
      color: #0c1017;
      border: none;
      border-radius: 14px;
      padding: 15px;
      font-size: 17px;
      font-weight: 700;
      cursor: pointer;
    }
    button.submit:disabled { opacity: 0.6; }
    .status {
      margin-top: 14px;
      padding: 12px;
      border-radius: 12px;
      font-size: 14px;
      display: none;
    }
    .status.ok { display: block; background: #064e3b; color: #a7f3d0; }
    .status.err { display: block; background: #7f1d1d; color: #fecaca; }
  </style>
</head>
<body>
  <div class="card">
    <h1>🍳 שליחת מתכון לטאבלט במטבח</h1>
    <p class="sub">פשוט הדביקו קישור ל-Instagram Reel (או Pinterest / אתר מתכונים) ולחצו שלח — המערכת שולפת ומפרקת אוטומטית את הכיתוב, המצרכים והשלבים בלי העתק-הדבק!</p>

    <form id="form">
      <label for="url">קישור למתכון / Instagram Reel</label>
      <input id="url" type="url" dir="ltr" placeholder="https://www.instagram.com/reel/..." />

      <label for="title">שם המתכון (אופציונלי — נשלף אוטומטית)</label>
      <input id="title" type="text" placeholder="השאירו ריק לשליפה אוטומטית" />

      <label for="caption">כיתוב ידני (אופציונלי — רק לפוסטים פרטיים)</label>
      <textarea id="caption" placeholder="הדביקו כאן את הכיתוב מה-Reel...&#10;מצרכים:&#10;200 גרם פסטה&#10;2 כפות שמן זית..."></textarea>

      <label>קטגוריות</label>
      <div class="tags" id="tags">
        <button type="button" class="tag active" data-tag="אינסטגרם">אינסטגרם</button>
        <button type="button" class="tag" data-tag="ארוחת ערב">ארוחת ערב</button>
        <button type="button" class="tag" data-tag="מהיר">מהיר</button>
        <button type="button" class="tag" data-tag="קינוחים">קינוחים</button>
        <button type="button" class="tag" data-tag="מאפים">מאפים</button>
        <button type="button" class="tag" data-tag="סלטים">סלטים</button>
      </div>

      <button type="submit" class="submit" id="btn">שלח למסך המטבח ✨</button>
      <div id="status" class="status"></div>
    </form>
  </div>

  <script>
    const selectedTags = new Set(['אינסטגרם']);
    document.querySelectorAll('.tag').forEach((el) => {
      el.addEventListener('click', () => {
        const tag = el.dataset.tag;
        if (selectedTags.has(tag)) {
          selectedTags.delete(tag);
          el.classList.remove('active');
        } else {
          selectedTags.add(tag);
          el.classList.add('active');
        }
      });
    });

    document.getElementById('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn');
      const status = document.getElementById('status');
      const url = document.getElementById('url').value.trim();
      const title = document.getElementById('title').value.trim();
      const caption = document.getElementById('caption').value.trim();

      if (!url && !title && !caption) {
        status.className = 'status err';
        status.textContent = 'נא להדביק קישור או טקסט של מתכון.';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'שולח לטאבלט...';
      status.className = 'status';

      try {
        const resp = await fetch('./api/recipes/quick-add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url,
            title,
            caption,
            tags: Array.from(selectedTags)
          })
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'שגיאה בשמירה');
        status.className = 'status ok';
        status.textContent = '✓ המתכון "' + data.recipe.title + '" נשמר ומופיע עכשיו בטאבלט!';
        document.getElementById('url').value = '';
        document.getElementById('title').value = '';
        document.getElementById('caption').value = '';
      } catch (err) {
        status.className = 'status err';
        status.textContent = 'שגיאה: ' + err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'שלח למסך המטבח ✨';
      }
    });
  </script>
</body>
</html>`;
}
