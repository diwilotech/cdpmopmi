// Gantt interactivo (sin librerías): arrastra una barra para mover sus fechas, estira sus bordes para cambiar la duración,
// arrastra el triángulo para cambiar el avance y une dos barras (punto del extremo derecho → otra barra) para crear una dependencia.
// Toca una flecha para quitar la dependencia. Zoom por días, semanas o meses. Funciona con mouse y con el dedo (pointer events).
//   PMGantt(el, tareas, { editable, onOpen(tarea), onChanged(), guardar(id, cambios) })
//   tarea: { id, nombre, grupo, inicio, fin, avance, estado, hito, depende_de, responsable }
window.PMGantt = (function () {
  const DIA = 86400000;
  const ms = (d) => Date.parse(d + 'T12:00:00Z');
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const sumar = (d, n) => iso(ms(d) + n * DIA);
  const dias = (a, b) => Math.round((ms(b) - ms(a)) / DIA);
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const fmt = (d) => { const x = new Date(ms(d)); return `${x.getUTCDate()} ${MESES[x.getUTCMonth()]}`; };
  const ESCALAS = { dia: { px: 34, pad: 4, nombre: 'Días' }, semana: { px: 15, pad: 7, nombre: 'Semanas' }, mes: { px: 4.5, pad: 20, nombre: 'Meses' } };
  const FILA = 36, CAB = 46;

  const css = `.gt{border:1px solid var(--bs-border-color);border-radius:12px;overflow:hidden;background:var(--bs-body-bg);font-size:.82rem;user-select:none;-webkit-user-select:none}
.gt-tb{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:7px 10px;border-bottom:1px solid var(--bs-border-color);background:rgba(var(--bs-body-color-rgb),.03)}
.gt-tb .btn{padding:.15rem .55rem;font-size:.78rem}
.gt-wrap{display:grid;grid-template-columns:var(--gt-izq,300px) 1fr;max-height:var(--gt-alto,560px);overflow:auto;position:relative}
.gt-izq{position:sticky;left:0;z-index:4;background:var(--bs-body-bg);border-right:1px solid var(--bs-border-color)}
.gt-izq .cab{height:${CAB}px;display:grid;grid-template-columns:1fr 62px 62px 38px;align-items:end;padding:0 8px 6px;font-weight:600;color:var(--bs-secondary-color);border-bottom:1px solid var(--bs-border-color);position:sticky;top:0;background:var(--bs-body-bg);z-index:2}
.gt-izq .f{height:${FILA}px;display:grid;grid-template-columns:1fr 62px 62px 38px;align-items:center;padding:0 8px;border-bottom:1px solid var(--bs-border-color);gap:4px}
.gt-izq .f span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gt-izq .f .n{cursor:pointer}.gt-izq .f .n:hover{color:var(--dw-p)}
.gt-izq .f.g{font-weight:700;background:rgba(var(--bs-body-color-rgb),.035)}
.gt-izq .f .d{color:var(--bs-secondary-color);font-variant-numeric:tabular-nums;font-size:.76rem}
.gt-der{position:relative}
.gt-cab{position:sticky;top:0;z-index:3;height:${CAB}px;background:var(--bs-body-bg);border-bottom:1px solid var(--bs-border-color)}
.gt-cab .m,.gt-cab .s{position:absolute;white-space:nowrap;color:var(--bs-secondary-color);border-left:1px solid var(--bs-border-color);padding-left:4px;overflow:hidden}
.gt-cab .m{top:0;height:23px;line-height:23px;font-weight:600;color:var(--bs-body-color)}.gt-cab .s{top:23px;height:23px;line-height:23px;font-size:.72rem}
.gt-cuerpo{position:relative}
.gt-fila{position:absolute;left:0;right:0;height:${FILA}px;border-bottom:1px solid var(--bs-border-color)}.gt-fila.g{background:rgba(var(--bs-body-color-rgb),.035)}
.gt-fin{position:absolute;top:0;bottom:0;background:rgba(var(--bs-body-color-rgb),.045)}
.gt-hoy{position:absolute;top:0;bottom:0;width:2px;background:#dc2626;z-index:2;pointer-events:none}
.gt-b{position:absolute;height:22px;border-radius:6px;background:color-mix(in srgb,var(--dw-p,#4f46e5) 30%,var(--bs-body-bg));border:1px solid color-mix(in srgb,var(--dw-p,#4f46e5) 60%,transparent);z-index:3;touch-action:none}
.gt-b.ed{cursor:grab}.gt-b.ed:active{cursor:grabbing}.gt-b .av{position:absolute;left:0;top:0;bottom:0;background:var(--dw-p,#4f46e5);border-radius:5px 0 0 5px;pointer-events:none}
.gt-b .tx{position:absolute;left:100%;top:1px;margin-left:8px;white-space:nowrap;color:var(--bs-body-color);font-size:.76rem;pointer-events:none}
.gt-b.late{border:2px solid #dc2626}.gt-b.hecha{background:color-mix(in srgb,#16a34a 35%,var(--bs-body-bg));border-color:#16a34a}.gt-b.hecha .av{background:#16a34a}
.gt-b .hl,.gt-b .hr{position:absolute;top:-2px;bottom:-2px;width:10px;cursor:ew-resize;z-index:2}.gt-b .hl{left:-5px}.gt-b .hr{right:-5px}
.gt-b .hp{position:absolute;bottom:-9px;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:8px solid var(--bs-body-color);margin-left:-6px;cursor:ew-resize;opacity:0;z-index:2}
.gt-b .lk{position:absolute;right:-16px;top:5px;width:11px;height:11px;border-radius:50%;border:2px solid var(--dw-p,#4f46e5);background:var(--bs-body-bg);cursor:crosshair;opacity:0;z-index:2}
.gt-b.ed:hover .hp,.gt-b.ed:hover .lk,.gt-b.ed.act .hp,.gt-b.ed.act .lk{opacity:1}
.gt-b.res{height:10px;border-radius:2px;background:var(--bs-body-color);border:0;opacity:.55;cursor:default}
.gt-b.hito{width:18px!important;height:18px;transform:rotate(45deg);border-radius:3px;background:#d97706;border:0}
.gt-b.hito .tx{transform:rotate(-45deg);transform-origin:left;left:22px;top:-4px}
.gt-svg{position:absolute;left:0;top:0;pointer-events:none;z-index:2;overflow:visible}.gt-svg path.v{pointer-events:stroke;cursor:pointer}
.gt-tip{position:fixed;z-index:2000;background:var(--bs-body-color);color:var(--bs-body-bg);padding:4px 8px;border-radius:6px;font-size:.76rem;pointer-events:none;white-space:nowrap}
.gt-ley{display:flex;flex-wrap:wrap;gap:12px;padding:6px 10px;border-top:1px solid var(--bs-border-color);color:var(--bs-secondary-color);font-size:.76rem}
@media (max-width:640px){.gt-wrap{--gt-izq:150px}.gt-izq .cab,.gt-izq .f{grid-template-columns:1fr}.gt-izq .cab span:not(:first-child),.gt-izq .f span:not(:first-child){display:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  return function PMGantt(el, tareasIn, { editable = false, onOpen, onChanged, guardar } = {}) {
    const { api, esc, toast, confirm } = window.App;
    const save = guardar || ((id, body) => api(`/api/planificacion/tareas/${id}`, { method: 'PATCH', body }));
    const tareas = tareasIn.map((t) => ({ ...t }));
    let escala = el._gtEscala || null;

    function pintar() {
      const ts = tareas.filter((t) => t.inicio && t.fin);
      const sin = tareas.length - ts.length;
      if (!ts.length) { el.innerHTML = window.App.empty('bi-bar-chart-steps', 'Agrega tareas con fecha de inicio y fin para ver el cronograma.'); return; }
      const hoy = window.App.Crud.todayCo();
      const ini0 = ts.reduce((m, t) => (t.inicio < m ? t.inicio : m), ts[0].inicio), fin0 = ts.reduce((m, t) => (t.fin > m ? t.fin : m), ts[0].fin);
      if (!escala) { const span = dias(ini0, fin0); escala = span <= 45 ? 'dia' : span <= 240 ? 'semana' : 'mes'; }
      const E = ESCALAS[escala], px = E.px;
      // Rango: con margen; empieza en lunes (días/semanas) o en el día 1 (meses)
      let a = sumar(ini0, -E.pad);
      if (escala === 'mes') a = a.slice(0, 8) + '01'; else { const w = new Date(ms(a)).getUTCDay(); a = sumar(a, -((w + 6) % 7)); }
      const b = sumar(fin0 > hoy || dias(fin0, hoy) > 60 ? fin0 : hoy, E.pad * 2);
      const total = dias(a, b) + 1, ancho = Math.ceil(total * px);
      const x = (d) => dias(a, d) * px;

      // Filas: grupos (con barra resumen) y tareas ordenadas por inicio
      const grupos = [...new Set(ts.map((t) => t.grupo || ''))].sort((p, q) => {
        const mi = (g) => ts.filter((t) => (t.grupo || '') === g).reduce((m, t) => (t.inicio < m ? t.inicio : m), '9999');
        return mi(p).localeCompare(mi(q));
      });
      const filas = [];
      for (const g of grupos) {
        const del = ts.filter((t) => (t.grupo || '') === g).sort((p, q) => (p.inicio + p.id).localeCompare(q.inicio + q.id));
        if (grupos.length > 1 || g) filas.push({ g: g || 'Sin grupo', ini: del.reduce((m, t) => (t.inicio < m ? t.inicio : m), del[0].inicio), fin: del.reduce((m, t) => (t.fin > m ? t.fin : m), del[0].fin), av: Math.round(del.reduce((s, t) => s + (t.estado === 'hecha' ? 100 : t.avance || 0) * (dias(t.inicio, t.fin) + 1), 0) / del.reduce((s, t) => s + dias(t.inicio, t.fin) + 1, 0)) });
        del.forEach((t) => filas.push({ t }));
      }
      const fila = new Map(); filas.forEach((f, i) => { if (f.t) fila.set(f.t.id, i); });

      // Cabecera: meses arriba; días o semanas abajo
      let cab = '', fondo = '';
      for (let d = a.slice(0, 8) + '01'; d <= b; d = sumar(d.slice(0, 8) + '28', 4).slice(0, 8) + '01') {
        const l = Math.max(0, x(d)), r = Math.min(ancho, x(sumar(sumar(d.slice(0, 8) + '28', 4).slice(0, 8) + '01', 0)));
        if (r > l) cab += `<div class="m" style="left:${l}px;width:${r - l}px">${MESES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}</div>`;
      }
      if (escala === 'dia') for (let i = 0; i < total; i++) { const d = sumar(a, i), w = new Date(ms(d)).getUTCDay(); cab += `<div class="s" style="left:${i * px}px;width:${px}px;text-align:center;padding:0">${+d.slice(8)}</div>`; if (w === 0 || w === 6) fondo += `<div class="gt-fin" style="left:${i * px}px;width:${px}px"></div>`; }
      else if (escala === 'semana') for (let i = 0; i < total; i += 7) { cab += `<div class="s" style="left:${i * px}px;width:${7 * px}px">${+sumar(a, i).slice(8)}</div>`; fondo += `<div class="gt-fin" style="left:${(i + 5) * px}px;width:${2 * px}px"></div>`; }

      const alto = filas.length * FILA;
      const izq = filas.map((f) => (f.g ? `<div class="f g"><span title="${esc(f.g)}"><i class="bi bi-folder2-open me-1"></i>${esc(f.g)}</span><span class="d">${fmt(f.ini)}</span><span class="d">${fmt(f.fin)}</span><span class="d">${dias(f.ini, f.fin) + 1}</span></div>`
        : `<div class="f" data-fila="${f.t.id}"><span class="n" data-abrir="${f.t.id}" title="${esc(f.t.nombre)}${f.t.responsable ? ` · ${esc(f.t.responsable)}` : ''}">${f.t.hito ? '<i class="bi bi-diamond-fill text-warning me-1"></i>' : ''}${esc(f.t.nombre)}</span><span class="d" data-i>${fmt(f.t.inicio)}</span><span class="d" data-f>${fmt(f.t.fin)}</span><span class="d" data-n>${dias(f.t.inicio, f.t.fin) + 1}</span></div>`)).join('');
      const filasBg = filas.map((f, i) => `<div class="gt-fila ${f.g ? 'g' : ''}" style="top:${i * FILA}px"></div>`).join('');
      const barras = filas.map((f, i) => {
        const top = i * FILA + 7;
        if (f.g) return `<div class="gt-b res" style="left:${x(f.ini)}px;width:${(dias(f.ini, f.fin) + 1) * px}px;top:${top + 6}px" title="${esc(f.g)} · ${f.av}%"></div>`;
        const t = f.t, av = t.estado === 'hecha' ? 100 : t.avance || 0, late = t.fin < hoy && t.estado !== 'hecha';
        if (t.hito) return `<div class="gt-b hito ${editable ? 'ed' : ''}" data-id="${t.id}" style="left:${x(t.fin) + px / 2 - 9}px;top:${top + 2}px" title="${esc(t.nombre)} · ${fmt(t.fin)}"><span class="tx">${esc(t.nombre)}</span>${editable ? '<span class="lk" style="right:-20px;top:3px;transform:rotate(-45deg)"></span>' : ''}</div>`;
        return `<div class="gt-b ${editable ? 'ed' : ''} ${late ? 'late' : ''} ${t.estado === 'hecha' ? 'hecha' : ''}" data-id="${t.id}" style="left:${x(t.inicio)}px;width:${Math.max(px, (dias(t.inicio, t.fin) + 1) * px)}px;top:${top}px" title="${esc(t.nombre)} · ${fmt(t.inicio)} → ${fmt(t.fin)} · ${av}%${late ? ' · vencida' : ''}">
          <span class="av" style="width:${av}%"></span><span class="tx">${esc(t.nombre)} · ${av}%</span>${editable ? `<span class="hl"></span><span class="hr"></span><span class="hp" style="left:${av}%"></span><span class="lk"></span>` : ''}</div>`;
      }).join('');
      const hoyL = hoy >= a && hoy <= b ? `<div class="gt-hoy" style="left:${x(hoy) + px / 2}px"></div>` : '';

      el.innerHTML = `<div class="gt"><div class="gt-tb"><div class="btn-group btn-group-sm">${Object.entries(ESCALAS).map(([k, v]) => `<button type="button" class="btn ${k === escala ? 'btn-primary' : 'btn-outline-secondary'}" data-esc="${k}">${v.nombre}</button>`).join('')}</div>
          <button type="button" class="btn btn-sm btn-outline-secondary" data-hoy><i class="bi bi-crosshair me-1"></i>Hoy</button><span data-conf></span>
          <span class="ms-auto small text-body-secondary">${editable ? 'Arrastra para mover · estira los bordes · ▲ avance · ● une tareas' : 'Solo lectura'}${sin ? ` · ${sin} sin fechas` : ''}</span></div>
        <div class="gt-wrap"><div class="gt-izq"><div class="cab"><span>Tarea</span><span>Inicio</span><span>Fin</span><span>Días</span></div>${izq}</div>
          <div class="gt-der" style="width:${ancho}px"><div class="gt-cab">${cab}</div><div class="gt-cuerpo" style="height:${alto}px">${fondo}${filasBg}${hoyL}<svg class="gt-svg" width="${ancho}" height="${alto}"></svg>${barras}</div></div></div>
        <div class="gt-ley"><span><i class="bi bi-square-fill" style="color:var(--dw-p)"></i> avance</span><span><i class="bi bi-square-fill text-success"></i> hecha</span><span><i class="bi bi-diamond-fill text-warning"></i> hito</span><span><i class="bi bi-square text-danger"></i> vencida</span><span><i class="bi bi-dash-lg text-danger"></i> hoy</span><span><i class="bi bi-arrow-right"></i> dependencia (roja si no se respeta)</span></div></div>`;

      const wrap = el.querySelector('.gt-wrap'), cuerpo = el.querySelector('.gt-cuerpo'), svg = el.querySelector('.gt-svg');
      const izqW = el.querySelector('.gt-izq').offsetWidth;
      // Dependencias: flecha del fin de la predecesora al inicio de la tarea
      function flechas() {
        const conf = [];
        svg.innerHTML = '<defs><marker id="gtA" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>' + ts.filter((t) => t.depende_de && fila.has(t.depende_de) && fila.has(t.id)).map((t) => {
          const p = ts.find((y) => y.id === t.depende_de);
          const mal = t.inicio <= p.fin; if (mal) conf.push(t);
          const x1 = x(p.fin) + px, y1 = fila.get(p.id) * FILA + FILA / 2, x2 = x(t.inicio), y2 = fila.get(t.id) * FILA + FILA / 2;
          const c = mal ? '#dc2626' : 'var(--bs-secondary-color)', m = Math.max(x1 + 8, x2 - 8);
          const d = x2 - 8 >= x1 + 8 ? `M${x1},${y1} H${m} V${y2} H${x2 - 1}` : `M${x1},${y1} H${x1 + 8} V${y1 + (y2 > y1 ? FILA / 2 : -FILA / 2)} H${x2 - 12} V${y2} H${x2 - 1}`;
          return `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.6" style="color:${c}" marker-end="url(#gtA)"/>${editable ? `<path class="v" d="${d}" fill="none" stroke="transparent" stroke-width="10" data-dep="${t.id}"><title>Depende de «${esc(p.nombre)}» · toca para quitar</title></path>` : ''}`;
        }).join('');
        const cf = el.querySelector('[data-conf]');
        cf.innerHTML = conf.length ? `<button type="button" class="btn btn-sm btn-outline-danger" data-correr title="Mueve las tareas que empiezan antes de que termine la que las precede, conservando su duración"><i class="bi bi-arrow-right-square me-1"></i>Correr ${conf.length} dependiente(s)</button>` : '';
      }
      flechas();
      // Al abrir: muestra hoy (o el inicio)
      const ver = (d) => { wrap.scrollLeft = Math.max(0, x(d) - (wrap.clientWidth - izqW) / 3); };
      ver(hoy >= ini0 && hoy <= fin0 ? hoy : ini0);

      el.querySelectorAll('[data-esc]').forEach((bt) => bt.onclick = () => { escala = bt.dataset.esc; el._gtEscala = escala; pintar(); });
      el.querySelector('[data-hoy]').onclick = () => ver(hoy);
      el.querySelector('.gt-izq').addEventListener('click', (e) => { const n = e.target.closest('[data-abrir]'); if (n && onOpen) onOpen(tareas.find((t) => String(t.id) === n.dataset.abrir)); });

      // Correr dependientes en cascada (respeta la duración)
      el.querySelector('.gt-tb').addEventListener('click', async (e) => {
        if (!e.target.closest('[data-correr]')) return;
        const cambios = new Map();
        for (let vuelta = 0; vuelta < 50; vuelta++) {
          let algo = false;
          for (const t of ts) {
            const p = t.depende_de && ts.find((y) => y.id === t.depende_de);
            if (p && t.inicio <= p.fin) { const dur = dias(t.inicio, t.fin); t.inicio = sumar(p.fin, 1); t.fin = sumar(t.inicio, dur); cambios.set(t.id, t); algo = true; }
          }
          if (!algo) break;
        }
        try { for (const t of cambios.values()) await save(t.id, { inicio: t.inicio, fin: t.fin }); toast(`${cambios.size} tarea(s) corridas`); onChanged?.(); } catch (x2) { toast(x2.message, false); }
        pintar();
      });

      if (!editable) { cuerpo.addEventListener('click', (e) => { const bb = e.target.closest('.gt-b[data-id]'); if (bb && onOpen) onOpen(tareas.find((t) => String(t.id) === bb.dataset.id)); }); return; }

      // Quitar dependencia
      svg.addEventListener('click', async (e) => {
        const p = e.target.closest('[data-dep]'); if (!p) return;
        const t = ts.find((y) => String(y.id) === p.dataset.dep);
        if (!(await confirm({ title: 'Quitar la dependencia', text: `«${t.nombre}» ya no dependerá de otra tarea.`, ok: 'Quitar' }))) return;
        try { await save(t.id, { depende_de: null }); t.depende_de = null; toast('Dependencia quitada'); flechas(); onChanged?.(); } catch (x2) { toast(x2.message, false); }
      });

      // Arrastrar: mover, estirar, avance o unir
      let tip = null;
      const verTip = (ev, txt) => { tip ||= Object.assign(document.createElement('div'), { className: 'gt-tip' }); if (!tip.isConnected) document.body.appendChild(tip); tip.textContent = txt; tip.style.left = `${ev.clientX + 12}px`; tip.style.top = `${ev.clientY - 28}px`; };
      cuerpo.addEventListener('pointerdown', (ev) => {
        const bar = ev.target.closest('.gt-b.ed[data-id]'); if (!bar || ev.button > 0) return;
        const t = ts.find((y) => String(y.id) === bar.dataset.id);
        const modo = ev.target.classList.contains('hl') ? 'ini' : ev.target.classList.contains('hr') ? 'fin' : ev.target.classList.contains('hp') ? 'av' : ev.target.classList.contains('lk') ? 'unir' : t.hito ? 'hito' : 'mover';
        ev.preventDefault(); bar.setPointerCapture(ev.pointerId); bar.classList.add('act');
        const x0 = ev.clientX, o = { inicio: t.inicio, fin: t.fin, avance: t.avance || 0 }, w0 = bar.offsetWidth;
        let movio = false, linea = null;
        const mover = (e2) => {
          const dx = e2.clientX - x0; if (Math.abs(dx) > 3) movio = true; if (!movio) return;
          const n = Math.round(dx / px);
          if (modo === 'mover' || modo === 'hito') { t.inicio = sumar(o.inicio, n); t.fin = sumar(o.fin, n); }
          else if (modo === 'ini') t.inicio = sumar(o.inicio, n) > t.fin ? t.fin : sumar(o.inicio, n);
          else if (modo === 'fin') t.fin = sumar(o.fin, n) < t.inicio ? t.inicio : sumar(o.fin, n);
          if (modo === 'av') {
            const r = bar.getBoundingClientRect(); t.avance = Math.max(0, Math.min(100, Math.round(((e2.clientX - r.left) / w0) * 20) * 5));
            bar.querySelector('.av').style.width = `${t.avance}%`; bar.querySelector('.hp').style.left = `${t.avance}%`; bar.querySelector('.tx').textContent = `${t.nombre} · ${t.avance}%`;
            return verTip(e2, `Avance ${t.avance}%`);
          }
          if (modo === 'unir') {
            const r = cuerpo.getBoundingClientRect(), x1 = x(t.fin) + px, y1 = fila.get(t.id) * FILA + FILA / 2;
            linea ||= svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'line'));
            Object.entries({ x1, y1, x2: e2.clientX - r.left, y2: e2.clientY - r.top, stroke: 'var(--dw-p)', 'stroke-width': 2, 'stroke-dasharray': '4 3' }).forEach(([k, v]) => linea.setAttribute(k, v));
            return verTip(e2, 'Suelta sobre la tarea que depende de esta');
          }
          if (t.hito) bar.style.left = `${x(t.fin) + px / 2 - 9}px`;
          else { bar.style.left = `${x(t.inicio)}px`; bar.style.width = `${Math.max(px, (dias(t.inicio, t.fin) + 1) * px)}px`; }
          const f = el.querySelector(`[data-fila="${t.id}"]`); if (f) { f.querySelector('[data-i]').textContent = fmt(t.inicio); f.querySelector('[data-f]').textContent = fmt(t.fin); f.querySelector('[data-n]').textContent = dias(t.inicio, t.fin) + 1; }
          verTip(e2, `${fmt(t.inicio)} → ${fmt(t.fin)} · ${dias(t.inicio, t.fin) + 1} días`);
          flechas();
        };
        const soltar = async (e2) => {
          bar.removeEventListener('pointermove', mover); bar.removeEventListener('pointerup', soltar); bar.removeEventListener('pointercancel', soltar);
          bar.classList.remove('act'); tip?.remove();
          if (!movio) { if (modo !== 'unir' && onOpen) onOpen(tareas.find((y) => y.id === t.id)); return; }
          const revertir = () => { Object.assign(t, o); pintar(); };
          try {
            if (modo === 'unir') {
              linea?.remove();
              bar.style.pointerEvents = 'none'; const dest = document.elementFromPoint(e2.clientX, e2.clientY)?.closest('.gt-b[data-id]'); bar.style.pointerEvents = '';
              const d = dest && ts.find((y) => String(y.id) === dest.dataset.id);
              if (!d || d.id === t.id) return;
              await save(d.id, { depende_de: t.id }); d.depende_de = t.id; flechas(); toast(`«${d.nombre}» ahora depende de «${t.nombre}»`);
            } else if (modo === 'av') { if (t.avance === o.avance) return; await save(t.id, { avance: t.avance }); if (t.avance === 100) t.estado = 'hecha'; else if (t.avance > 0 && t.estado === 'pendiente') t.estado = 'en_curso'; toast(`Avance ${t.avance}%`); pintar(); }
            else { if (t.inicio === o.inicio && t.fin === o.fin) return; await save(t.id, { inicio: t.inicio, fin: t.fin }); toast(`${t.nombre}: ${fmt(t.inicio)} → ${fmt(t.fin)}`); }
            const orig = tareas.find((y) => y.id === t.id); Object.assign(orig, t);
            onChanged?.();
          } catch (x2) { toast(x2.message, false); revertir(); }
        };
        bar.addEventListener('pointermove', mover); bar.addEventListener('pointerup', soltar); bar.addEventListener('pointercancel', soltar);
      });
    }
    pintar();
  };
})();
