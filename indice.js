/* =====================================================================
   Índice DF de Vitalidade Facial — Kaptora Face Scan
   Cinco pilares com peso (somam 100). Cada pilar recebe nota de 0 a 4
   (4 = melhor). Índice = soma de peso × nota ÷ 4.
   A IA sugere a nota de Contorno a partir das medidas da DF Análise;
   o profissional valida ou muda todas as notas.
   Pilar Pele: com a foto de luz polarizada (película na luz + filtro na
   lente) gera o mapa de manchas e de vermelhidão. Sem ela, a nota de
   pele fica marcada como estimativa.
   ===================================================================== */

export const PILARES = [
  { id:'volume',    nome:'Volume',                 peso:25, sobre:'Reposição e distribuição de volume nos compartimentos da face.' },
  { id:'contorno',  nome:'Contorno',               peso:25, sobre:'Definição de mandíbula, mento e transição rosto–pescoço.' },
  { id:'pele',      nome:'Pele',                   peso:20, sobre:'Textura, manchas, vermelhidão e viço.' },
  { id:'musculo',   nome:'Músculo e tônus',        peso:15, sobre:'Sustentação, flacidez e atividade muscular.' },
  { id:'percepcao', nome:'Percepção da paciente',  peso:15, sobre:'Como a paciente percebe o próprio rosto hoje.' }
];
const ROTULOS = ['Muito comprometido', 'Comprometido', 'Moderado', 'Bom', 'Ótimo'];
const CHAVE_POLARIZADA = 'kaptora-luz-polarizada';

export function luzPolarizadaAtiva(){ try { return localStorage.getItem(CHAVE_POLARIZADA) === '1'; } catch(e){ return false; } }
export function definirLuzPolarizada(v){ try { v ? localStorage.setItem(CHAVE_POLARIZADA, '1') : localStorage.removeItem(CHAVE_POLARIZADA); } catch(e){} }

export function calcularIndice(notas){
  let total = 0, feitos = 0;
  PILARES.forEach(p => { const n = notas && notas[p.id]; if (typeof n === 'number'){ total += p.peso * n / 4; feitos++; } });
  return { total:Math.round(total), feitos, completo:feitos === PILARES.length };
}

/* ---------- Sugestão de Contorno pela DF Análise ---------- */
// Usa as medidas de mento, ângulo cervicomentoniano, mandíbula e linha E (notas 0–10) e converte para 0–4.
async function sugerirContorno(frente, perfil, config){
  if (!frente && !perfil) return null;
  try {
    const m = await import('./analise.js');
    const T = m.__teste; T.A.config = config; T.A.dados = T.A.dados || {};
    if (frente) await T.carregarFoto('frente', frente);
    if (perfil) await T.carregarFoto('perfil', perfil);
    const ms = [...(frente ? T.medidas('frente') : []), ...(perfil ? T.medidas('perfil') : [])]
      .filter(x => ['mento', 'cervical', 'mandibula', 'eline'].includes(x.id) && typeof x.nota === 'number' && isFinite(x.nota));
    if (!ms.length) return null;
    const media = ms.reduce((s, x) => s + x.nota, 0) / ms.length;
    return { nota:Math.max(0, Math.min(4, Math.round(media * 0.4))), base:ms.map(x => x.id), media:Math.round(media * 10) / 10 };
  } catch(e){ console.error('sugestão de contorno', e); return null; }
}

/* ---------- Mapa de cores da pele (foto com luz polarizada) ---------- */
// Índices aproximados por pixel: melanina ~ log(1/R); vermelhidão ~ log(R) − log(G).
// Normaliza entre os percentis 5 e 95 da própria foto, então o mapa mostra onde está
// mais concentrado NESTA foto (apoio visual, não diagnóstico).
async function mapaPele(blob, tipo){
  const bmp = await createImageBitmap(blob);
  const esc = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const W = Math.round(bmp.width * esc), H = Math.round(bmp.height * esc);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently:true }); cx.drawImage(bmp, 0, 0, W, H);
  const im = cx.getImageData(0, 0, W, H), px = im.data, N = W * H;
  const v = new Float32Array(N), pele = new Uint8Array(N);
  for (let i = 0; i < N; i++){
    const r = px[i*4] + 1, g = px[i*4+1] + 1, b = px[i*4+2] + 1;
    // Só tons de pele (descarta fundo, cabelo e roupa de forma simples)
    pele[i] = (r > 60 && r > g && r > b && (r - Math.min(g, b)) > 12) ? 1 : 0;
    v[i] = tipo === 'vermelhidao' ? Math.log10(r / g) : Math.log10(256 / r);
  }
  const amostra = []; for (let i = 0; i < N; i += 7) if (pele[i]) amostra.push(v[i]);
  if (amostra.length < 50) return null;
  amostra.sort((a, b) => a - b);
  const lo = amostra[Math.floor(amostra.length * 0.05)], hi = amostra[Math.floor(amostra.length * 0.95)], span = Math.max(1e-6, hi - lo);
  const cor = tipo === 'vermelhidao'
    ? t => [255, Math.round(230 - 200 * t), Math.round(150 - 130 * t)]
    : t => [Math.round(110 - 40 * t), Math.round(70 - 30 * t), Math.round(190 + 50 * t)];   // manchas em roxo-azulado
  for (let i = 0; i < N; i++){
    if (!pele[i]){ const c = (px[i*4] + px[i*4+1] + px[i*4+2]) / 3 * 0.35; px[i*4] = px[i*4+1] = px[i*4+2] = c; continue; }
    const t = Math.max(0, Math.min(1, (v[i] - lo) / span));
    const a = t < 0.35 ? 0 : (t - 0.35) / 0.65 * 0.85, [R, G, B] = cor(t);
    const cinza = (px[i*4] + px[i*4+1] + px[i*4+2]) / 3;
    px[i*4] = cinza * (1 - a) + R * a; px[i*4+1] = cinza * (1 - a) + G * a; px[i*4+2] = cinza * (1 - a) + B * a;
  }
  cx.putImageData(im, 0, 0);
  return cv;
}

/* ---------- Radar ---------- */
function radarSVG(notas){
  const S = 260, c = S / 2, R = 92, n = PILARES.length;
  const pt = (i, f) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [c + Math.cos(a) * R * f, c + Math.sin(a) * R * f]; };
  let s = `<svg viewBox="-70 -10 ${S + 140} ${S + 20}" width="100%" style="max-width:380px" role="img" aria-label="Radar dos cinco pilares">`;
  for (let k = 1; k <= 4; k++) s += `<polygon points="${PILARES.map((_, i) => pt(i, k / 4).join(',')).join(' ')}" fill="none" stroke="var(--linha)" stroke-width="1"/>`;
  PILARES.forEach((p, i) => { const [x, y] = pt(i, 1); s += `<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" stroke="var(--linha)"/>`; });
  const tem = PILARES.some(p => typeof notas[p.id] === 'number');
  if (tem){
    const pol = PILARES.map((p, i) => pt(i, (notas[p.id] || 0) / 4).join(',')).join(' ');
    s += `<polygon points="${pol}" fill="color-mix(in srgb,var(--acento) 30%,transparent)" stroke="var(--acento)" stroke-width="2"/>`;
    PILARES.forEach((p, i) => { if (typeof notas[p.id] !== 'number') return; const [x, y] = pt(i, notas[p.id] / 4); s += `<circle cx="${x}" cy="${y}" r="4" fill="var(--acento)"/>`; });
  }
  PILARES.forEach((p, i) => {
    const [x, y] = pt(i, 1.22), anc = Math.abs(x - c) < 8 ? 'middle' : x > c ? 'start' : 'end';
    const nome = p.id === 'percepcao' ? 'Percepção' : p.id === 'musculo' ? 'Músculo/tônus' : p.nome;
    s += `<text x="${x}" y="${y}" text-anchor="${anc}" dominant-baseline="middle" font-size="11" fill="var(--fg2)">${nome} ${typeof notas[p.id] === 'number' ? notas[p.id] : '–'}</text>`;
  });
  return s + '</svg>';
}

const ESTILO = `
.idf{max-width:760px;margin:0 auto;padding:20px 16px 60px;display:grid;gap:16px}
.idf h1{font-family:var(--f-display);font-weight:400;margin:0;font-size:26px}
.idf .sub{color:var(--fg2);font-size:14px;margin:2px 0 0}
.idf .topo{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
.idf .placar{display:grid;grid-template-columns:auto 1fr;gap:16px;align-items:center}
@media (max-width:560px){.idf .placar{grid-template-columns:1fr;justify-items:center;text-align:center}}
.idf .numero{font:600 56px/1 var(--f-num);color:var(--fg)}
.idf .numero small{font-size:18px;color:var(--fg2)}
.idf .pilar{display:grid;gap:8px}
.idf .pilar .cab{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
.idf .pilar .peso{font:500 13px var(--f-num);color:var(--fg2)}
.idf .notas{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.idf .notas button{border:1px solid var(--linha);background:var(--cartao);border-radius:10px;padding:8px 2px;cursor:pointer;display:grid;gap:2px;line-height:1.15}
.idf .notas button b{font:600 18px var(--f-num)}
.idf .notas button span{font-size:10.5px;color:var(--fg2)}
.idf .notas button[aria-pressed="true"]{border-color:var(--acento);box-shadow:inset 0 0 0 1px var(--acento);background:color-mix(in srgb,var(--acento) 14%,var(--cartao))}
.idf .sugestao{font-size:13px;color:var(--fg2);display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.idf .etiqueta{font-size:12px;border:1px solid var(--linha);border-radius:999px;padding:2px 10px;color:var(--fg2)}
.idf .etiqueta.alerta{border-color:var(--alerta);color:var(--alerta)}
.idf textarea{width:100%;min-height:56px;border:1px solid var(--linha);border-radius:10px;background:var(--cartao);padding:8px 10px;resize:vertical}
.idf .mapa{display:grid;gap:8px}
.idf .mapa canvas,.idf .mapa img{width:100%;max-width:420px;border-radius:10px;border:1px solid var(--linha)}
.idf .abas{display:flex;gap:6px;flex-wrap:wrap}
.idf .abas button{border:1px solid var(--linha);background:var(--cartao);border-radius:999px;padding:4px 12px;font-size:13px;cursor:pointer}
.idf .abas button[aria-pressed="true"]{border-color:var(--acento);color:var(--acento)}
.idf .aviso{font-size:12.5px;color:var(--fg2);margin:0}
.idf .acoes{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
`;

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));

/**
 * Abre a tela do Índice DF.
 * opc: { host, paciente, data, indice, frente, perfil, config, polarizada:{ ativa, url, enviar(blob)→{caminho,url}, baixar(caminho)→blob },
 *        salvar(indice), aoVoltar() }
 */
export async function abrirIndice(opc){
  const { host } = opc;
  const I = Object.assign({ versao:1, notas:{}, obs:{}, polarizada:null, sugestoes:{} }, JSON.parse(JSON.stringify(opc.indice || {})));
  I.notas = I.notas || {}; I.obs = I.obs || {}; I.sugestoes = I.sugestoes || {};
  let mapaAtual = 'original', blobPolar = null, mudou = false;

  host.innerHTML = `<style>${ESTILO}</style><div class="idf">
    <div class="topo"><div><h1>Índice DF de Vitalidade Facial</h1><p class="sub">${esc(opc.paciente)} · ${esc(opc.data)}</p></div>
      <button class="btn sec peq" type="button" id="idf-voltar">Voltar à ficha</button></div>
    <section class="cartao placar"><div id="idf-radar"></div><div><div class="numero" id="idf-num">–<small> / 100</small></div>
      <p class="sub" id="idf-feitos"></p>
      <p class="aviso">Nota de 0 a 4 em cada pilar (4 = melhor). Índice = soma de peso × nota ÷ 4.</p></div></section>
    <div id="idf-pilares" style="display:grid;gap:12px"></div>
    <p class="aviso">O Índice DF e o mapa de cores são apoio à avaliação do profissional, não diagnóstico. As sugestões automáticas precisam ser conferidas.</p>
    <div class="acoes"><button class="btn" type="button" id="idf-salvar">Salvar índice na ficha</button><span class="status" id="idf-status" aria-live="polite"></span></div>
  </div>`;
  const $ = s => host.querySelector(s);

  function atualizarPlacar(){
    const r = calcularIndice(I.notas);
    $('#idf-radar').innerHTML = radarSVG(I.notas);
    $('#idf-num').innerHTML = (r.feitos ? r.total : '–') + '<small> / 100</small>';
    $('#idf-feitos').textContent = r.completo ? 'Todos os pilares avaliados.' : `${r.feitos} de 5 pilares avaliados${r.feitos ? ' (o total sobe ao completar)' : ''}.`;
  }

  function cartaoPilar(p){
    const sec = document.createElement('section'); sec.className = 'cartao pilar'; sec.dataset.p = p.id;
    sec.innerHTML = `<div class="cab"><h2 style="margin:0">${p.nome}</h2><span class="peso">peso ${p.peso}</span></div>
      <p class="sub" style="margin:0">${p.sobre}</p>
      <div class="sugestao" data-s></div>
      <div class="notas" role="group" aria-label="Nota de ${p.nome}">${ROTULOS.map((r, n) => `<button type="button" data-n="${n}" aria-pressed="${I.notas[p.id] === n}"><b>${n}</b><span>${r}</span></button>`).join('')}</div>
      <textarea placeholder="Observações (opcional)" data-o>${esc(I.obs[p.id] || '')}</textarea>`;
    sec.querySelectorAll('.notas button').forEach(b => b.onclick = () => {
      const n = +b.dataset.n; I.notas[p.id] = I.notas[p.id] === n ? undefined : n; if (I.notas[p.id] === undefined) delete I.notas[p.id];
      sec.querySelectorAll('.notas button').forEach(x => x.setAttribute('aria-pressed', String(I.notas[p.id] === +x.dataset.n)));
      mudou = true; atualizarPlacar(); atualizarSugestao(p.id);
    });
    sec.querySelector('[data-o]').oninput = e => { I.obs[p.id] = e.target.value; mudou = true; };
    if (p.id === 'pele') sec.append(blocoPolarizada());
    return sec;
  }

  function atualizarSugestao(id){
    const box = host.querySelector(`[data-p="${id}"] [data-s]`); if (!box) return;
    box.innerHTML = '';
    if (id === 'contorno'){
      const s = I.sugestoes.contorno;
      if (s === 'calculando'){ box.innerHTML = '<span class="etiqueta">IA calculando sugestão pelas medidas…</span>'; return; }
      if (s && typeof s.nota === 'number'){
        box.innerHTML = `<span class="etiqueta">Sugestão da IA: ${s.nota} (${ROTULOS[s.nota]})</span><span>pelas medidas de mento, pescoço e mandíbula</span>`;
        if (I.notas.contorno !== s.nota){ const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sec peq'; b.textContent = 'Usar sugestão'; b.onclick = () => host.querySelector(`[data-p="contorno"] [data-n="${s.nota}"]`).click(); box.append(b); }
      } else if (s === null) box.innerHTML = '<span class="etiqueta">Sem sugestão: faltam fotos de frente/perfil legíveis</span>';
    }
    if (id === 'pele' && !I.polarizada) box.innerHTML = '<span class="etiqueta alerta">Estimativa: sem foto de luz polarizada</span>';
  }

  function blocoPolarizada(){
    const div = document.createElement('div'); div.className = 'mapa';
    if (!opc.polarizada || !opc.polarizada.ativa){
      div.innerHTML = '<p class="aviso">Luz polarizada desligada neste aparelho (Configurações). A nota de pele vale como estimativa pelas fotos comuns.</p>';
      return div;
    }
    div.innerHTML = `<strong style="font-size:14px">Foto com luz polarizada</strong>
      <p class="aviso">Use a película na luz e o filtro na lente juntos, foto de frente, sem maquiagem. O mapa realça onde há mais pigmento ou vermelhidão nesta foto.</p>
      <div class="acoes"><label class="btn sec peq" style="cursor:pointer">Tirar ou escolher foto<input type="file" accept="image/*" capture="environment" hidden data-f></label><span class="status" data-st></span></div>
      <div class="abas" data-abas hidden>
        <button type="button" data-m="original" aria-pressed="true">Foto</button>
        <button type="button" data-m="manchas" aria-pressed="false">Manchas e sardas</button>
        <button type="button" data-m="vermelhidao" aria-pressed="false">Vermelhidão</button></div>
      <div data-vis></div>`;
    const st = div.querySelector('[data-st]'), vis = div.querySelector('[data-vis]'), abas = div.querySelector('[data-abas]');
    async function mostrar(){
      if (!blobPolar) return;
      abas.hidden = false; vis.innerHTML = '';
      abas.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === mapaAtual)));
      if (mapaAtual === 'original'){ const im = new Image(); im.src = URL.createObjectURL(blobPolar); im.alt = 'Foto com luz polarizada'; vis.append(im); return; }
      st.textContent = 'Gerando mapa…';
      const cv = await mapaPele(blobPolar, mapaAtual);
      st.textContent = cv ? '' : 'Não achei pele suficiente na foto para o mapa.';
      if (cv) vis.append(cv);
    }
    abas.querySelectorAll('button').forEach(b => b.onclick = () => { mapaAtual = b.dataset.m; mostrar(); });
    div.querySelector('[data-f]').onchange = async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      st.textContent = 'Enviando foto…';
      try { const r = await opc.polarizada.enviar(f); I.polarizada = r.caminho; blobPolar = f; mudou = true; st.textContent = 'Foto salva.'; atualizarSugestao('pele'); mapaAtual = 'manchas'; mostrar(); }
      catch(err){ console.error(err); st.textContent = 'Não enviou: ' + (err.message || err); }
    };
    if (I.polarizada){ st.textContent = 'Carregando foto…'; opc.polarizada.baixar(I.polarizada).then(b => { blobPolar = b; st.textContent = ''; mostrar(); }).catch(() => st.textContent = 'Não carregou a foto polarizada.'); }
    return div;
  }

  PILARES.forEach(p => $('#idf-pilares').append(cartaoPilar(p)));
  PILARES.forEach(p => atualizarSugestao(p.id));
  atualizarPlacar();

  async function salvar(){
    const r = calcularIndice(I.notas);
    const dados = { versao:1, notas:I.notas, obs:I.obs, polarizada:I.polarizada, sugestoes:(I.sugestoes.contorno && typeof I.sugestoes.contorno === 'object') ? { contorno:I.sugestoes.contorno } : {},
      total:r.total, completo:r.completo, pele_estimativa:!I.polarizada, atualizado_em:new Date().toISOString() };
    await opc.salvar(dados); mudou = false; return dados;
  }
  $('#idf-salvar').onclick = async () => {
    const b = $('#idf-salvar'), st = $('#idf-status'); b.disabled = true; st.textContent = 'Salvando…';
    try { await salvar(); st.textContent = 'Salvo na ficha.'; } catch(e){ console.error(e); st.textContent = 'Não salvou: ' + (e.message || e); }
    b.disabled = false;
  };
  $('#idf-voltar').onclick = async () => {
    if (mudou){ try { await salvar(); } catch(e){ console.error(e); if (!confirm('Não consegui salvar o índice. Sair mesmo assim?')) return; } }
    host.innerHTML = ''; opc.aoVoltar && opc.aoVoltar();
  };

  // Sugestão de contorno em segundo plano (não trava a tela)
  if (!I.sugestoes.contorno || typeof I.sugestoes.contorno !== 'object'){
    I.sugestoes.contorno = 'calculando'; atualizarSugestao('contorno');
    sugerirContorno(opc.frente, opc.perfil, opc.config).then(s => { I.sugestoes.contorno = s; atualizarSugestao('contorno'); });
  }
}
