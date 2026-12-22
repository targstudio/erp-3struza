import {S,contaNome,equipeNome,favNome,parcNome} from '../dados.js';
import {UI,monthCtl} from '../estado.js';
import {PRAZO,comissoesMes,pillT} from '../regras.js';
import {histBtn} from './historico.js';
import {pgCurto} from '../forms/pagamento.js';
import {chequeTxt,ehCheque,semDados,statusCheque,venceCheque} from '../cheques.js';
import {brl,esc,fd,fkg,mLabel,mShort,num,today} from '../util.js';

/* ---------- Contas a pagar / receber ---------- */
const PILL_CHQ={vencido:['p-late','Venceu · confirmar'],aguardando:['p-open','Cheque a compensar'],compensado:['p-ok','Compensado'],semDados:['p-info','Cheque sem dados'],dadosVencidos:['p-late','Registrar dados']};
function linhaCheque(x,lado){const m=x.chq;const[k,l]=PILL_CHQ[x.st];const sd=semDados(m);
  return `<tr class="${x.st==='vencido'||x.st==='dadosVencidos'?'late':''}"><td class="num">${fd(x.vencimento)}${sd?'<div class="muted" style="font-size:12px">prazo dos dados</div>':''}</td>
    <td>${esc(x.descricao)} <span class="pill p-grey">Cheque</span><div class="muted" style="font-size:12.5px">${esc(chequeTxt(m))} · ${esc(contaNome(m.contaId))}${m.compensadoEm?' · compensou em '+fd(m.compensadoEm):''}</div></td>
    <td>${x.parceiroId?esc(parcNome(x.parceiroId)):'<span class="muted">—</span>'}</td><td class="muted">${esc(x.categoria)}</td><td class="r">${brl(x.valor)}</td><td><span class="pill ${k}">${l}</span></td>
    <td class="acts" style="white-space:nowrap">${m.pendente?(sd?'':`<button class="btn sm pri" data-act="chqOk" data-id="${m.id}">Compensou</button> <button class="btn sm" data-act="chqPrazo" data-id="${m.id}">Novo prazo</button> `)+`<button class="btn sm${sd?' pri':''}" data-act="chqDados" data-id="${m.id}">${sd?'Registrar dados':'Editar'}</button>`:`<button class="btn sm" data-go="cheques">Ver cheques</button>`} ${histBtn('movimentos',m.id)}</td></tr>`}
// comissão de cada vendedor nas vendas do mês (pela data da venda)
function comCard(mes){const l=comissoesMes(mes).sort((a,b)=>b.valor-a.valor);if(!l.length)return'';const T=k=>l.reduce((a,e)=>a+e[k],0);
  return `<div class="card"><div class="card-h"><h2>Comissões das vendas de ${mLabel(mes).toLowerCase()}</h2><div class="sp"><button class="btn sm" data-go="cadastros" data-v="vendedor">Ver vendedores</button></div></div>
    <div class="tbl-wrap"><table><thead><tr><th>Vendedor</th><th class="r">Vendas</th><th class="r">PP grão vendido</th><th class="r">Comissão</th><th class="r">Já paga</th><th class="r">A pagar</th></tr></thead><tbody>
    ${l.map(e=>`<tr><td>${esc(equipeNome(e.equipeId))}</td><td class="r">${e.vendas}</td><td class="r">${fkg(e.kg)}</td><td class="r"><b>${brl(e.valor)}</b></td><td class="r">${e.pago?brl(e.pago):'—'}</td><td class="r ${e.aberto?'neg':''}">${e.aberto?brl(e.aberto):'—'}</td></tr>`).join('')}
    </tbody>${l.length>1?`<tfoot><tr><td>Total</td><td class="r">${T('vendas')}</td><td class="r">${fkg(T('kg'))}</td><td class="r">${brl(T('valor'))}</td><td class="r">${brl(T('pago'))}</td><td class="r">${brl(T('aberto'))}</td></tr></tfoot>`:''}</table></div></div>`}
function vTitulos(lado){
  const mes=UI.mes;const t=today();
  // cheques a compensar também aparecem aqui (recebidos em Contas a receber, emitidos em Contas a pagar)
  const chq=S.movimentos.filter(m=>ehCheque(m)&&!m.devolvido&&m.ref?.col!=='titulos'&&(lado==='pagar')===(m.tipo==='saida')).map(m=>{const st=statusCheque(m,t);
    return{id:m.id,chq:m,st,vencimento:m.pendente?(semDados(m)&&!m.cheque.bomPara?m.cheque.prazoDados:venceCheque(m)):m.compensadoEm,
      descricao:m.descricao||'Cheque',parceiroId:m.parceiroId||'',categoria:m.categoria||'',valor:num(m.valor),pago:!m.pendente,pagoEm:m.compensadoEm,valorPago:num(m.valor),contaId:m.contaId}});
  // conta já baixada com cheque que ainda não compensou: continua contando como em aberto
  const pendT=new Map();S.movimentos.forEach(m=>{if(m.pendente&&!m.devolvido&&m.ref?.col==='titulos'){const a=pendT.get(m.ref.id)||[];a.push(m);pendT.set(m.ref.id,a)}});
  const tits=S.titulos.filter(x=>x.lado===lado).map(x=>pendT.has(x.id)?{...x,chqPend:pendT.get(x.id)}:x);
  let list=[...tits,...chq];
  const doMes=list.filter(x=>x.vencimento.slice(0,7)===mes);
  // cheque vencido (ou sem dados no prazo) conta como atrasado: está esperando você confirmar
  const atrasTodos=list.filter(x=>x.chq?x.st==='vencido'||x.st==='dadosVencidos':x.chqPend?x.chqPend.some(m=>['vencido','dadosVencidos'].includes(statusCheque(m,t))):!x.pago&&x.vencimento<t);
  let rows=UI.filtroT==='atrasado'?atrasTodos:doMes;
  if(UI.filtroT==='aberto')rows=rows.filter(x=>!x.pago||x.chqPend);
  if(UI.filtroT==='pago')rows=rows.filter(x=>x.pago&&!x.chqPend);
  if(UI.busca){const q=UI.busca.toLowerCase();rows=rows.filter(x=>(x.descricao+' '+(x.categoria||'')+' '+favNome(x)).toLowerCase().includes(q))}
  rows.sort((a,b)=>a.vencimento.localeCompare(b.vencimento));UI.titRows=rows;
  const aberto=doMes.filter(x=>!x.pago||x.chqPend).reduce((a,x)=>a+num(x.valor),0);
  const pago=doMes.filter(x=>x.pago&&!x.chqPend).reduce((a,x)=>a+num(x.valor),0);
  const fixas=doMes.filter(x=>!x.chq&&x.natureza==='fixa').reduce((a,x)=>a+num(x.valor),0);
  const verbo=lado==='pagar'?'Pagar':'Receber';
  const modoPill=x=>x.renova?`<span class="pill p-info">${x.freq==='semanal'?'Semanal':'Mensal'} · renova sozinho</span>`:x.modo==='recorrente'?`<span class="pill p-info">${x.freq==='semanal'?'Semanal':'Recorrente'} ${x.parcela}/${x.totalParcelas}</span>`:x.modo==='parcelada'?`<span class="pill p-info">Parcela ${x.parcela}/${x.totalParcelas}</span>`+(PRAZO[x.prazoMeio]?` <span class="pill p-grey">${PRAZO[x.prazoMeio]}</span>`:''):'';
  return{sub:lado==='pagar'?'Despesas fixas, variáveis, recorrentes e parceladas':'Recebimentos únicos e parcelados',
    actions:`<button class="btn" data-act="csvTit" data-lado="${lado}">Baixar CSV</button><button class="btn pri" data-act="novoTitulo" data-lado="${lado}">+ Nova conta a ${lado}</button>`,html:`
  <div class="grid kpis">
    <div class="kpi"><span>Em aberto em ${mShort(mes).toLowerCase()}</span><b class="${lado==='pagar'?'neg':'pos'}">${brl(aberto)}</b><small>${doMes.filter(x=>!x.pago||x.chqPend).length} lançamento(s)</small></div>
    <div class="kpi"><span>${lado==='pagar'?'Pago':'Recebido'} em ${mShort(mes).toLowerCase()}</span><b>${brl(pago)}</b><small>${doMes.filter(x=>x.pago&&!x.chqPend).length} lançamento(s)</small></div>
    ${lado==='pagar'?`<div class="kpi"><span>Contas fixas no mês</span><b>${brl(fixas)}</b><small>Variáveis/pontuais ${brl(doMes.reduce((a,x)=>a+num(x.valor),0)-fixas)}</small></div>`:''}
    <div class="kpi"><span>Atrasados (todos os meses)</span><b class="${atrasTodos.length?'neg':''}">${brl(atrasTodos.reduce((a,x)=>a+num(x.valor),0))}</b><small>${atrasTodos.length} lançamento(s)</small></div>
  </div>
  ${lado==='pagar'?comCard(mes):''}
  <div class="card">
    <div class="card-h"><div class="toolbar">${monthCtl()}<div class="seg">${[['todos','Todos'],['aberto','Em aberto'],['pago',lado==='pagar'?'Pagos':'Recebidos'],['atrasado','Atrasados']].map(([k,l])=>`<button data-act="filtroT" data-v="${k}" class="${UI.filtroT===k?'on':''}">${l}</button>`).join('')}</div></div>
      <div class="sp"><input class="search" id="busca" placeholder="Buscar…" value="${esc(UI.busca)}"></div></div>
    <div class="tbl-wrap"><table><thead><tr><th>Vencimento</th><th>Descrição</th><th>${lado==='pagar'?'Fornecedor / favorecido':'Cliente / pagador'}</th><th>Categoria</th><th class="r">Valor</th><th>Situação</th><th></th></tr></thead><tbody>
    ${rows.map(x=>x.chq?linhaCheque(x,lado):`<tr><td class="num">${fd(x.vencimento)}</td><td>${esc(x.descricao)} ${modoPill(x)} ${lado==='pagar'?`<span class="pill p-grey">${x.natureza==='fixa'?'Fixa':'Variável'}</span>`:''}${x.pago?`<div class="muted" style="font-size:12.5px">${lado==='pagar'?'Pago':'Recebido'} em ${fd(x.pagoEm)} · ${(x.pagamentos||[]).length?x.pagamentos.map(p=>`${esc(pgCurto(p,lado==='pagar'))} · ${esc(contaNome(p.contaId))}${x.pagamentos.length>1?' '+brl(p.valor):''}`).join('<br>'):esc(contaNome(x.contaId))}</div>`:''}</td>
      <td>${x.parceiroId?esc(parcNome(x.parceiroId)):x.equipeId?`${esc(equipeNome(x.equipeId))}<div class="muted" style="font-size:12px">${x.ref?.comissao?'vendedor':'equipe'}</div>`:'<span class="muted">—</span>'}</td><td class="muted">${esc(x.categoria||'')}</td><td class="r">${brl(x.valor)}</td><td>${x.chqPend?`<span class="pill p-open">Cheque a compensar</span>${x.chqPend.map(m=>`<div class="muted" style="font-size:12px;margin-top:3px">${brl(m.valor)} · ${semDados(m)?'sem dados':'vence '+fd(venceCheque(m))} <button class="link" data-act="chqDados" data-id="${m.id}">editar</button></div>`).join('')}`:pillT(x)}</td>
      <td class="acts">${x.pago?`<button class="btn sm" data-act="estornar" data-id="${x.id}">Estornar</button>`:`<button class="btn sm pri" data-act="baixar" data-id="${x.id}">${verbo}</button> <button class="btn sm" data-act="editTitulo" data-id="${x.id}">Editar</button>${x.prazoMeio==='promissoria'?` <button class="btn sm" data-act="npTit" data-id="${x.id}" title="Imprimir a nota promissória desta parcela">Promissória</button>`:''}`} <button class="btn sm danger" data-act="delTitulo" data-id="${x.id}">Excluir</button> ${histBtn('titulos',x.id)}</td></tr>`).join('')||`<tr><td colspan="7"><div class="empty"><b>Nada por aqui</b>${UI.filtroT==='atrasado'?'Nenhuma conta atrasada.':'Nenhuma conta com vencimento em '+mLabel(mes)+'.'}</div></td></tr>`}
    </tbody>${rows.length?`<tfoot><tr><td colspan="4">${rows.length} lançamento(s)</td><td class="r">${brl(rows.reduce((a,x)=>a+num(x.valor),0))}</td><td colspan="2"></td></tr></tfoot>`:''}</table></div>
  </div>`};
}

export {vTitulos};
