/* =====================================================================
   Kaptora Face Scan — botão "Atualizar" (ícone redondo)
   Baixa de novo as páginas e scripts do app, sem usar a cópia guardada
   no aparelho, e recarrega. Uso: <button data-atualizar> em qualquer tela.
   ===================================================================== */
(function(){
  const ARQUIVOS = ['./', './index.html', './captura.html', './painel.html', './admin.html',
    './marca.js', './analise.js', './indice.js', './atualizar.js'];
  const ICONE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>';
  const SETA = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  const CSS = `.btn-voltar,.btn-atualizar{width:40px;height:40px;border-radius:50%;border:1px solid var(--linha,#e3dac8);background:var(--cartao,#fffdf8);color:var(--acento,#9c8152);display:inline-grid;place-items:center;cursor:pointer;flex:none;padding:0}
.btn-voltar[hidden]{display:none}
.btn-voltar:hover,.btn-atualizar:hover{border-color:var(--acento,#9c8152)}
.btn-atualizar.girando svg{animation:kaptora-gira .8s linear infinite}
@keyframes kaptora-gira{to{transform:rotate(360deg)}}`;
  async function atualizar(botao){
    if (botao){ botao.classList.add('girando'); botao.disabled = true; }
    try {
      await Promise.all(ARQUIVOS.map(a => fetch(a, { cache:'reload' }).catch(() => null)));
      if ('caches' in window){ const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); }
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations){
        const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(r => r.unregister()));
      }
    } catch(e){ console.error('atualizar', e); }
    const u = new URL(location.href); u.searchParams.set('v', Date.now().toString(36));
    location.replace(u.toString());
  }
  window.kaptoraAtualizar = atualizar;
  function montar(){
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    document.querySelectorAll('[data-voltar]').forEach(b => {
      b.classList.add('btn-voltar'); b.type = 'button';
      b.title = 'Voltar'; b.setAttribute('aria-label', 'Voltar à tela anterior');
      b.innerHTML = SETA;
      b.addEventListener('click', () => {
        if (typeof window.kaptoraVoltar === 'function') return window.kaptoraVoltar();
        if (history.length > 1) history.back(); else location.href = './';
      });
    });
    document.querySelectorAll('[data-atualizar]').forEach(b => {
      b.classList.add('btn-atualizar'); b.type = 'button';
      b.title = 'Atualizar o Kaptora'; b.setAttribute('aria-label', 'Atualizar o Kaptora');
      b.innerHTML = ICONE; b.addEventListener('click', () => atualizar(b));
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
