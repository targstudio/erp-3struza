import {S,parcNome} from '../dados.js';
import {UI} from '../estado.js';
import {embNome,estoque,codVenda} from '../regras.js';
import {brl,esc,fd,fkg,fnum,swatch} from '../util.js';

/* ---------- Estoque ---------- */
const SEP='||';
const chaveMat=(tipo,cor)=>tipo+SEP+cor;

function vEstoque(){
  const todos=estoque();
  let rows=todos.filter(e=>Math.abs(e.kg)>0.0001||Math.abs(e.un)>0.0001);
  const all=rows,zerados=todos.length-rows.length;
  if(UI.estZero)rows=todos;
  // filtro com vários materiais (tipo + cor) ao mesmo tempo
  const base=rows,sel=new Set(UI.estSel||[]),filtrado=sel.size>0;
  if(filtrado)rows=rows.filter(e=>sel.has(chaveMat(e.tipo,e.cor)));
  const combos={};base.forEach(e=>{(combos[e.tipo]||(combos[e.tipo]=new Set())).add(e.cor)});
  sel.forEach(k=>{const [t,c]=k.split(SEP);(combos[t]||(combos[t]=new Set())).add(c)});
  const porTipo={};all.forEach(e=>{const p=porTipo[e.tipo]||(porTipo[e.tipo]={kg:0,valor:0,saco:0,bigbag:0,granel:0,cores:{}});p.kg+=e.kg;p.valor+=e.valor;p[e.embalagem]+=e.embalagem==='granel'?e.kg:e.un;p.cores[e.cor]=(p.cores[e.cor]||0)+e.kg});
  const maxT=Math.max(1,...Object.values(porTipo).map(p=>p.kg));
  // kardex
  const kx=[];
  S.compras.forEach(c=>(c.itens||[]).forEach(it=>kx.push({data:c.data,o:'Compra #'+c.numero,p:parcNome(c.parceiroId),it,s:1})));
  S.vendas.forEach(c=>(c.itens||[]).forEach(it=>kx.push({data:c.data,o:'Venda '+codVenda(c),p:parcNome(c.parceiroId),it,s:-1})));
  S.ajustes.forEach(a=>kx.push({data:a.data,o:'Ajuste',p:a.motivo||'',it:a,s:a.sentido==='saida'?-1:1,aj:a.id}));
  kx.sort((a,b)=>b.data.localeCompare(a.data));
  const kxF=kx.filter(k=>!filtrado||sel.has(chaveMat(k.it.tipo,k.it.cor)));
  const kxShow=filtrado?kxF:kxF.slice(0,40);
  const totKg=rows.reduce((a,e)=>a+e.kg,0),totVal=rows.reduce((a,e)=>a+e.valor,0);
  const selTipos=new Set([...sel].map(k=>k.split(SEP)[0]));
  // custo médio só quando a seleção é de um tipo só (cada material tem sua média)
  const selCusto=filtrado&&selTipos.size===1&&totKg>0.0001?totVal/totKg:0;
  const nomeSel=[...sel].map(k=>k.split(SEP).join(' ')).join(' + ');
  const filtro=Object.keys(combos).length?`<div class="mat-filtro">${Object.entries(combos).map(([t,cs])=>{const ks=[...cs].map(c=>chaveMat(t,c)),tudo=ks.every(k=>sel.has(k));
    return`<div class="mat-linha"><button class="mat-tipo ${tudo?'on':''}" data-act="estSelTipo" data-v="${esc(t)}" title="Marcar ou desmarcar todas as cores">${esc(t)}</button>${[...cs].map(c=>{const k=chaveMat(t,c);return`<button class="mat-chip ${sel.has(k)?'on':''}" data-act="estSel" data-v="${esc(k)}">${swatch(c)}${esc(c)}</button>`}).join('')}</div>`}).join('')}
    ${filtrado?`<div class="mat-res"><span><b>${sel.size}</b> selecionado(s): ${esc(nomeSel)}</span><span>Peso <b class="num ${totKg<0?'neg':''}">${fkg(totKg)}</b></span>${selCusto?`<span>Custo médio <b class="num">${brl(selCusto)}/kg</b></span>`:''}<span>Valor <b class="num">${brl(totVal)}</b></span><button class="btn sm" data-act="estLimpar">Limpar seleção</button></div>`:`<div class="muted" style="font-size:13px">Clique nas cores para escolher um ou vários materiais. Clique no nome do tipo para marcar todas as cores dele.</div>`}</div>`:'';
  return{sub:'Saldo por tipo de material, cor e embalagem',actions:`<button class="btn" data-act="ajuste">Ajuste / estoque inicial</button>`,html:`
  <div class="grid stock">${Object.entries(porTipo).map(([t,p])=>`<div class="sc"><h3>${esc(t)}</h3><b class="num ${p.kg<0?'neg':''}">${fkg(p.kg)}</b><div class="bar"><i style="width:${Math.max(0,p.kg)/maxT*100}%"></i></div>
    <div class="muted" style="font-size:13px">${[p.saco?fnum(p.saco,0)+' sacos':'',p.bigbag?fnum(p.bigbag,0)+' big bags':'',p.granel?fkg(p.granel)+' a granel':''].filter(Boolean).join(' · ')||'—'}</div>
    <div style="font-size:13px;display:flex;flex-wrap:wrap;gap:4px 10px">${Object.entries(p.cores).filter(([,v])=>Math.abs(v)>0.01).map(([c,v])=>`<span>${swatch(c)}${esc(c)} <span class="muted num">${fkg(v)}</span></span>`).join('')}</div>
    <div class="muted" style="font-size:12.5px">Custo estimado ${brl(p.valor)}</div></div>`).join('')||`<div class="card"><div class="empty"><b>Estoque vazio</b>As compras entram no estoque automaticamente. Para material que já está no barracão, use “Ajuste / estoque inicial”.</div></div>`}</div>
  <div class="card"><div class="card-h"><h2>Saldo detalhado</h2><div class="sp toolbar">
    ${zerados?`<label style="display:flex;gap:6px;align-items:center;font-size:13.5px;white-space:nowrap"><input type="checkbox" data-act="estZero" ${UI.estZero?'checked':''}> Mostrar zerados (${zerados})</label>`:''}</div></div>
    ${filtro}
    <div class="tbl-wrap"><table><thead><tr><th>Material</th><th>Cor</th><th>Embalagem</th><th class="r">Peso da embalagem</th><th class="r">Qtd. embalagens</th><th class="r">Peso total</th><th class="r">Custo médio/kg</th><th class="r">Valor em estoque</th></tr></thead><tbody>
    ${rows.map(e=>`<tr><td>${esc(e.tipo)}</td><td>${swatch(e.cor)}${esc(e.cor)}</td><td>${esc(embNome(e.embalagem))}</td><td class="r">${e.embalagem==='granel'?'—':fkg(e.pesoUn)}</td><td class="r">${e.embalagem==='granel'?'—':fnum(e.un,0)}</td><td class="r ${e.kg<0?'neg':''}"><b>${fkg(e.kg)}</b></td><td class="r">${e.custoKg?brl(e.custoKg):'—'}</td><td class="r">${brl(e.valor)}</td></tr>`).join('')||'<tr><td colspan="8"><div class="empty">Nenhum item para o filtro.</div></td></tr>'}
    </tbody>${rows.length?`<tfoot><tr><td colspan="5">${filtrado?'Total da seleção':'Total'}</td><td class="r">${fkg(totKg)}</td><td class="r">${selCusto?brl(selCusto):''}</td><td class="r">${brl(totVal)}</td></tr></tfoot>`:''}</table></div></div>
  <div class="card"><div class="card-h"><h2>Movimentação de estoque</h2><span class="sp muted" style="font-size:13px">${filtrado?`${kxF.length} lançamento(s) de ${esc(nomeSel)}`:'últimos 40 lançamentos · escolha os materiais para ver tudo'}</span></div>
    <div class="tbl-wrap"><table><thead><tr><th>Data</th><th>Origem</th><th>Material</th><th>Embalagem</th><th class="r">Peso</th><th></th></tr></thead><tbody>
    ${kxShow.map(k=>`<tr><td class="num">${fd(k.data)}</td><td>${esc(k.o)} <span class="muted">${esc(k.p)}</span></td><td>${swatch(k.it.cor)}${esc(k.it.tipo)} ${esc(k.it.cor)}</td><td class="muted">${k.it.embalagem==='granel'?'Granel':fnum(k.it.qtd,0)+' × '+esc(embNome(k.it.embalagem))+' '+fnum(k.it.pesoUn,0)+' kg'}</td><td class="r ${k.s>0?'pos':'neg'}">${k.s>0?'+ ':'− '}${fkg(k.it.kg)}</td><td class="acts">${k.aj?`<button class="btn sm danger" data-act="delAjuste" data-id="${k.aj}">Excluir</button>`:''}</td></tr>`).join('')||'<tr><td colspan="6"><div class="empty">Sem movimentação.</div></td></tr>'}
    </tbody></table></div></div>`};
}

export {vEstoque,chaveMat,SEP};
