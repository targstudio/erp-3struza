import {S,byId,cfg,contaNome,parcNome} from './dados.js';
import {UI,periodo} from './estado.js';
import {pgTxt} from './forms/pagamento.js';
import {ORDEM,TIPOREC,recebidosPorConta} from './cheques.js';
import {modal} from './modal.js';
import {PRAZO,embNome,FORMA,FRETE,brutoItens,linked,codVenda,creditoCliente,rotOp,TIPOCONTA} from './regras.js';
import {MESES,brl,esc,fd,fkg,fnum,num,porExtenso,today} from './util.js';

/* ---------- Recibo / comprovante para imprimir ---------- */
const CSS_DOC=`body{font-family:Inter,system-ui,Arial,sans-serif;color:#1d2330;margin:32px;font-size:13px}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin:16px 0}
    th,td{padding:8px 6px;border-bottom:1px solid #e3e7ee;text-align:left}th{font-size:11px;text-transform:uppercase;color:#677085}.r{text-align:right}tfoot td{border-bottom:0}
    .top{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;border-bottom:2px solid #0B419E;padding-bottom:14px}.muted{color:#677085}
    .tot{font-size:16px;font-weight:700}.ass{margin-top:60px;display:flex;gap:40px}.ass div{flex:1;border-top:1px solid #1d2330;padding-top:6px;text-align:center}
    @media print{.noprint{display:none}body{margin:12mm}}`;
// tabela de itens: produto, cor, embalagem, quantidade, peso e (com preços) R$/kg e subtotal
function tabItens(o,precos,extraFoot=''){
  const n=precos?7:5;const desc=num(o.desconto);
  return `<table><thead><tr><th>Produto</th><th>Cor</th><th>Embalagem</th><th class="r">Qtd.</th><th class="r">Peso</th>${precos?'<th class="r">R$/kg</th><th class="r">Subtotal</th>':''}</tr></thead><tbody>
    ${(o.itens||[]).map(i=>`<tr><td>${esc(i.tipo)}</td><td>${esc(i.cor)}</td><td>${esc(embNome(i.embalagem))}${i.embalagem==='granel'?'':' de '+fnum(i.pesoUn,0)+' kg'}</td><td class="r">${i.embalagem==='granel'?'—':fnum(i.qtd,0)}</td><td class="r">${fkg(i.kg)}</td>${precos?`<td class="r">${brl(i.precoKg)}</td><td class="r">${brl(num(i.kg)*num(i.precoKg))}</td>`:''}</tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="3"><b>Total</b></td><td class="r"><b>${(o.itens||[]).some(i=>i.embalagem!=='granel')?fnum((o.itens||[]).reduce((a,i)=>a+(i.embalagem==='granel'?0:num(i.qtd)),0),0):''}</b></td><td class="r"><b>${fkg(o.totalKg)}</b></td>${precos?(desc?`<td></td><td class="r">${brl(brutoItens(o))}</td>`:`<td></td><td class="r tot">${brl(o.total)}</td>`):''}</tr>${precos&&desc?`<tr><td colspan="6">Desconto${num(o.descontoPct)?' ('+fnum(o.descontoPct,2).replace(/,00$/,'')+'%)':''}</td><td class="r">− ${brl(desc)}</td></tr><tr><td colspan="6"><b>Total com desconto</b></td><td class="r tot">${brl(o.total)}</td></tr>`:''}${extraFoot}</tfoot></table>`.replace(/colspan="6"/g,'colspan="'+(n-1)+'"');
}
const logoImg=()=>{const l=document.querySelector('.login-logo')?.src||'';return l?`<img src="${l}" style="height:34px">`:'<h1>3STRUZA</h1>'};
const blocoCliente=(p,rot='Cliente')=>`<p><b>${rot}:</b> ${esc(p.nome||'—')}${p.documento?' · '+esc(p.documento):''}${p.cidade||p.endereco?'<br>'+esc([p.endereco,p.cidade,p.uf].filter(Boolean).join(' · ')):''}${p.telefone?'<br>'+esc(p.telefone):''}</p>`;
// orçamento com preços, para o cliente aprovar
function orcamento(id){
  const o=byId('orcamentos',id);if(!o)return;const p=byId('parceiros',o.parceiroId)||{};const fr=o.frete||{};
  const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Orçamento nº ${o.numero} · 3STRUZA</title><style>${CSS_DOC}</style></head><body>
    <div class="top"><div>${logoImg()}</div><div style="text-align:right"><h1>Orçamento nº ${o.numero}</h1><div class="muted">Data ${fd(o.data)}${o.validade?' · válido até '+fd(o.validade):''}</div></div></div>
    ${blocoCliente(p)}
    ${tabItens(o,true)}
    ${fr.tipo==='fob'?`<p><b>Frete:</b> FOB · por conta do cliente${num(fr.valor)?' · estimado em '+brl(fr.valor):''}${fr.transportadora?' · '+esc(fr.transportadora):''}</p>`:fr.tipo==='cif'?'<p><b>Frete:</b> CIF · entrega por conta da 3STRUZA</p>':''}
    ${o.condicao?`<p><b>Condição de pagamento:</b> ${esc(o.condicao)}</p>`:''}${o.obs?`<p><b>Observações:</b> ${esc(o.obs)}</p>`:''}
    <p class="muted">Orçamento sujeito à disponibilidade de estoque na data da confirmação do pedido.</p>
    <div class="ass"><div>3STRUZA</div><div>De acordo · ${assCli(p.nome)}</div></div></body></html>`;
  verImpresso('Orçamento nº '+o.numero,html,'Cliente');
}
// recibo de adiantamento (ou de devolução) de cliente
function reciboAdiant(id){
  const a=byId('adiantamentos',id);if(!a)return;const p=byId('parceiros',a.parceiroId)||{};const dev=a.tipo==='devolucao';const v=a.vendaId?byId('vendas',a.vendaId):null;
  const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${rotOp('adiantamentos',a)} · 3STRUZA</title><style>${CSS_DOC}</style></head><body>
    <div class="top"><div>${logoImg()}</div><div style="text-align:right"><h1>${dev?'Recibo de devolução de adiantamento':'Recibo de adiantamento'} nº ${a.numero}</h1><div class="muted">Data ${fd(a.data)}</div></div></div>
    ${blocoCliente(p)}
    <p style="font-size:15px">${dev?`A 3STRUZA devolveu a ${esc(p.nome||'cliente')} o valor de <b>${brl(a.valor)}</b>, referente a crédito de adiantamento.`:`Recebemos de ${esc(p.nome||'cliente')} o valor de <b>${brl(a.valor)}</b> como adiantamento${v?`, junto com a venda ${codVenda(v)}`:''}. Esse valor fica como crédito do cliente, para abater em compras de material.`}</p>
    <table><thead><tr><th>Forma</th><th>Conta</th><th class="r">Valor</th></tr></thead><tbody>${(a.pagamentos||[]).map(x=>`<tr><td>${esc(pgTxt(x,dev))}</td><td>${esc(contaNome(x.contaId))}</td><td class="r">${brl(x.valor)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="2"><b>Total</b></td><td class="r tot">${brl(a.valor)}</td></tr></tfoot></table>
    <p><b>Crédito atual do cliente:</b> ${brl(creditoCliente(a.parceiroId))}</p>${a.obs?`<p><b>Observações:</b> ${esc(a.obs)}</p>`:''}
    <div class="ass"><div>3STRUZA</div><div>${assCli(p.nome)}</div></div></body></html>`;
  verImpresso(rotOp('adiantamentos',a),html,'Cliente');
}
// mostra o documento dentro do sistema; o botão imprime só o documento
// linha de assinatura do cliente, com nome e data
const assCli=(nome,rot='Cliente')=>`${esc(nome||rot)}<br><span class="muted">assinatura · data ___/___/_____</span>`;
// documentos para o cliente assinar saem em duas vias na mesma impressão: uma fica com a 3STRUZA e outra com o cliente
function duasVias(html,outro='Cliente'){
  const ini=html.indexOf('<body>')+6,fim=html.lastIndexOf('</body>');const corpo=html.slice(ini,fim);
  const via=(n,quem)=>`<div class="via${n>1?' via2':''}"><div class="via-tag">${n}ª via · ${quem}</div>${corpo}</div>`;
  return html.slice(0,ini).replace('</style>','.via-tag{text-align:right;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#677085;margin-bottom:6px}.via2{margin-top:40px;padding-top:24px;border-top:2px dashed #b9c0cc}@media print{.via2{break-before:page;margin-top:0;padding-top:0;border-top:0}}</style>')
    +via(1,'3STRUZA')+via(2,outro)+html.slice(fim)}
// vias: quem recebe a 2ª via ('Cliente' ou 'Fornecedor'); vazio imprime uma via só
function verImpresso(titulo,html,vias=''){
  html=html.replace(/<div class="noprint"[^]*?<\/div>/,'');if(vias)html=duasVias(html,vias);
  const f=modal(esc(titulo),`<iframe id="impFrame" title="${esc(titulo)}" style="width:100%;height:70vh;border:1px solid var(--line);border-radius:8px;background:#fff"></iframe>`,
    {wide:true,submit:'',extra:'<button type="button" class="btn pri" id="impPrint">Imprimir ou salvar em PDF</button>'});
  const fr=f.querySelector('#impFrame');fr.srcdoc=html;
  f.querySelector('#impPrint').onclick=()=>fr.contentWindow.print();
}
function romaneio(id){
  const o=byId('vendas',id);if(!o)return;const p=byId('parceiros',o.parceiroId)||{};const fr=o.frete||{};
  const logo=document.querySelector('.login-logo')?.src||'';
  const un=o.itens.reduce((a,i)=>a+(i.embalagem==='granel'?0:num(i.qtd)),0);
  const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Romaneio de transporte · Venda ${codVenda(o)} · 3STRUZA</title><style>
    body{font-family:Inter,system-ui,Arial,sans-serif;color:#1d2330;margin:32px;font-size:13px}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin:14px 0}
    th,td{padding:8px 6px;border:1px solid #d5dae3;text-align:left}th{font-size:11px;text-transform:uppercase;color:#677085;background:#f4f6f9}.r{text-align:right}
    .top{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;border-bottom:2px solid #0B419E;padding-bottom:14px}.muted{color:#677085}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin-top:14px}.ass{margin-top:56px;display:flex;gap:30px}.ass div{flex:1;border-top:1px solid #1d2330;padding-top:6px;text-align:center;font-size:12px}
    @media print{.noprint{display:none}body{margin:12mm}}</style></head><body>
    <div class="noprint" style="margin-bottom:16px"><button onclick="print()" style="padding:8px 14px;font-size:14px">Imprimir ou salvar em PDF</button></div>
    <div class="top"><div>${logo?`<img src="${logo}" style="height:34px">`:'<h1>3STRUZA</h1>'}</div>
      <div style="text-align:right"><h1>Romaneio de transporte</h1><div class="muted">Venda ${codVenda(o)} · ${fd(o.data)}</div></div></div>
    <div class="grid"><div><b>Destinatário:</b> ${esc(p.nome||'—')}${p.documento?'<br>'+esc(p.documento):''}${p.endereco||p.cidade?'<br>'+esc([p.endereco,p.cidade,p.uf].filter(Boolean).join(' · ')):''}${p.telefone?'<br>'+esc(p.telefone):''}</div>
      <div>${fr.tipo==='fob'?`<b>Frete:</b> FOB · por conta do cliente`:''}${[fr.transportadora?'<b>Transportadora:</b> '+esc(fr.transportadora):'',fr.placa?'<b>Placa:</b> '+esc(fr.placa):'',fr.motorista?'<b>Motorista:</b> '+esc(fr.motorista):''].filter(Boolean).map(x=>(fr.tipo==='fob'?'<br>':'')+x).join(fr.tipo==='fob'?'':'<br>')}</div></div>
    <table><thead><tr><th>#</th><th>Material</th><th>Cor</th><th>Embalagem</th><th class="r">Qtd.</th><th class="r">Peso unit.</th><th class="r">Peso total</th><th>Conferido</th></tr></thead><tbody>
      ${o.itens.map((i,k)=>`<tr><td>${k+1}</td><td>${esc(i.tipo)}</td><td>${esc(i.cor)}</td><td>${esc(embNome(i.embalagem))}</td><td class="r">${i.embalagem==='granel'?'—':fnum(i.qtd,0)}</td><td class="r">${i.embalagem==='granel'?'—':fkg(i.pesoUn)}</td><td class="r"><b>${fkg(i.kg)}</b></td><td></td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="4"><b>Total</b></td><td class="r"><b>${un?fnum(un,0):'—'}</b></td><td></td><td class="r"><b>${fkg(o.totalKg)}</b></td><td></td></tr></tfoot></table>
    <div class="grid"><div><b>Peso na balança (saída):</b> ____________ kg</div><div><b>Peso na balança (chegada):</b> ____________ kg</div></div>
    ${o.obs?`<p><b>Observações:</b> ${esc(o.obs)}</p>`:''}
    <div class="ass"><div>Expedição · 3STRUZA</div><div>Motorista${fr.motorista?' · '+esc(fr.motorista):''}</div><div>Recebido por · ${assCli(p.nome)}</div></div></body></html>`;
  verImpresso('Romaneio de transporte · Venda '+codVenda(o),html,'Cliente');
}
function recibo(col,id){
  const o=byId(col,id);if(!o)return;const isC=col==='compras';const p=byId('parceiros',o.parceiroId)||{};const{tit}=linked(id);
  const logo=document.querySelector('.login-logo')?.src||'';
  const pag=o.forma==='credito'?`${num(o.entrada)?`Entrada de ${brl(o.entrada)} + `:''}${tit.length} parcela(s)${PRAZO[o.prazoMeio]?' por '+PRAZO[o.prazoMeio]:''}: `+tit.slice().sort((a,b)=>a.parcela-b.parcela).map(t=>`${t.parcela}ª ${fd(t.vencimento)} ${brl(t.valor)}${t.pago?' (paga)':''}`).join(' · '):o.forma==='permuta'?'Troca / permuta'+(o.permutaDesc?': '+esc(o.permutaDesc):''):FORMA[o.forma];
  const uso=num(o.usoAdiant);
  const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${rotOp(col,o)} · 3STRUZA</title><style>
    body{font-family:Inter,system-ui,Arial,sans-serif;color:#1d2330;margin:32px;font-size:13px}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin:16px 0}
    th,td{padding:8px 6px;border-bottom:1px solid #e3e7ee;text-align:left}th{font-size:11px;text-transform:uppercase;color:#677085}.r{text-align:right}
    .top{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;border-bottom:2px solid #0B419E;padding-bottom:14px}.muted{color:#677085}
    .tot{font-size:16px;font-weight:700}.ass{margin-top:60px;display:flex;gap:40px}.ass div{flex:1;border-top:1px solid #1d2330;padding-top:6px;text-align:center}
    @media print{.noprint{display:none}body{margin:12mm}}</style></head><body>
    <div class="noprint" style="margin-bottom:16px"><button onclick="print()" style="padding:8px 14px;font-size:14px">Imprimir ou salvar em PDF</button></div>
    <div class="top"><div>${logo?`<img src="${logo}" style="height:34px">`:'<h1>3STRUZA</h1>'}</div>
      <div style="text-align:right"><h1>${isC?'Comprovante de compra #'+o.numero:'Recibo de venda '+codVenda(o)}</h1><div class="muted">Data ${fd(o.data)}</div></div></div>
    <p><b>${isC?'Fornecedor':'Cliente'}:</b> ${esc(p.nome||'—')}${p.documento?' · '+esc(p.documento):''}${p.cidade?'<br>'+esc([p.endereco,p.cidade,p.uf].filter(Boolean).join(' · ')):''}${p.telefone?'<br>'+esc(p.telefone):''}</p>
    ${tabItens(o,true,uso?`<tr><td colspan="6">Abatido do adiantamento do cliente</td><td class="r">− ${brl(uso)}</td></tr><tr><td colspan="6"><b>Valor pago nesta venda</b></td><td class="r"><b>${brl(num(o.total)-uso)}</b></td></tr>`:'')}
    ${o.frete?.tipo==='fob'?`<p><b>Frete:</b> FOB · por conta do cliente${num(o.frete.valor)?' · '+brl(o.frete.valor):''}${o.frete.transportadora?' · '+esc(o.frete.transportadora):''}${o.frete.placa?' · placa '+esc(o.frete.placa):''}</p>`:''}
    <p><b>Pagamento:</b> ${uso&&o.forma!=='adiantamento'?brl(uso)+' do adiantamento + ':''}${pag}${(o.pagamentos||[]).length>1||o.pagamentos?.[0]?.meio==='cheque'?'<br>'+o.pagamentos.map(x=>esc(pgTxt(x,isC))+' '+brl(x.valor)).join('<br>'):''}</p>${o.obs?`<p><b>Observações:</b> ${esc(o.obs)}</p>`:''}
    <div class="ass"><div>3STRUZA</div><div>${assCli(p.nome,isC?'Fornecedor':'Cliente')}</div></div></body></html>`;
  verImpresso(isC?'Comprovante · Compra #'+o.numero:'Recibo · Venda '+codVenda(o),html,isC?'Fornecedor':'Cliente');
}

/* ---------- Extrato dos caixas para apresentar ---------- */
// usa os mesmos filtros da tela Caixa (um caixa ou todos, e o período escolhido)
function extratoCaixa(){
  const contas=S.contas.filter(c=>c.ativo!==false);const fc=UI.filtroConta;const{ini,fim,label}=periodo();
  const logo=document.querySelector('.login-logo')?.src||'';
  // efeito de um lançamento no saldo de uma conta
  const ef=(m,cid)=>m.tipo==='transferencia'?(m.contaDestinoId===cid?num(m.valor):0)-(m.contaId===cid?num(m.valor):0):m.contaId!==cid?0:m.tipo==='entrada'?num(m.valor):-num(m.valor);
  const efG=m=>fc?ef(m,fc):m.tipo==='entrada'?num(m.valor):m.tipo==='saida'?-num(m.valor):0;
  const ord=S.movimentos.filter(m=>!m.pendente).sort((a,b)=>a.data.localeCompare(b.data)||(a.criadoEm||0)-(b.criadoEm||0));
  // posição de cada caixa no período
  const pos=(fc?contas.filter(c=>c.id===fc):contas).map(c=>{let antes=num(c.saldoInicial),e=0,sd=0;
    ord.forEach(m=>{const v=ef(m,c.id);if(!v)return;if(m.data<ini)antes+=v;else if(m.data<=fim){if(v>0)e+=v;else sd-=v}});
    return{c,antes,e,s:sd,depois:antes+e-sd}});
  const tot=pos.reduce((a,x)=>({antes:a.antes+x.antes,e:a.e+x.e,s:a.s+x.s,depois:a.depois+x.depois}),{antes:0,e:0,s:0,depois:0});
  // lançamentos do período com saldo acumulado
  let acc=tot.antes;const movs=[];
  ord.forEach(m=>{if(fc&&m.contaId!==fc&&m.contaDestinoId!==fc)return;if(m.data<ini||m.data>fim)return;const v=efG(m);acc+=v;movs.push({m,v,acc})});
  // no extrato geral as transferências entre caixas não mudam o total
  const entT=movs.reduce((a,x)=>a+Math.max(0,x.v),0),saiT=movs.reduce((a,x)=>a+Math.max(0,-x.v),0);
  const titulo=fc?'Extrato · '+contaNome(fc):'Extrato geral dos caixas';
  const per=UI.per==='tudo'?'Todo o período':(fd(ini)+' a '+fd(fim>today()?today():fim.replace(/-31$/,'-'+String(new Date(+fim.slice(0,4),+fim.slice(5,7),0).getDate()).padStart(2,'0'))));
  const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)} · 3STRUZA</title><style>
    body{font-family:Inter,system-ui,Arial,sans-serif;color:#1d2330;margin:32px;font-size:12.5px}h1{font-size:20px;margin:0}h2{font-size:14px;margin:22px 0 6px}
    table{width:100%;border-collapse:collapse;margin:8px 0}th,td{padding:6px 6px;border-bottom:1px solid #e3e7ee;text-align:left;vertical-align:top}th{font-size:10.5px;text-transform:uppercase;color:#677085}
    .r{text-align:right;white-space:nowrap}.pos{color:#1a7f45}.neg{color:#c0322b}.muted{color:#677085}tfoot td{font-weight:700;border-top:2px solid #1d2330}
    .top{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;border-bottom:2px solid #0B419E;padding-bottom:14px}
    .res{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:16px}.res div{border:1px solid #e3e7ee;border-radius:8px;padding:10px 12px}.res span{display:block;font-size:11px;color:#677085;text-transform:uppercase}.res b{font-size:16px}
    .ass{margin-top:50px;display:flex;gap:40px}.ass div{flex:1;border-top:1px solid #1d2330;padding-top:6px;text-align:center}
    @media print{body{margin:12mm}tr{break-inside:avoid}}</style></head><body>
    <div class="top"><div>${logo?`<img src="${logo}" style="height:34px">`:'<h1>3STRUZA</h1>'}</div>
      <div style="text-align:right"><h1>${esc(titulo)}</h1><div class="muted">${esc(per)} · emitido em ${fd(today())}</div></div></div>
    <div class="res"><div><span>Saldo inicial</span><b>${brl(tot.antes)}</b></div><div><span>Entradas</span><b class="pos">${brl(fc?tot.e:entT)}</b></div><div><span>Saídas</span><b class="neg">${brl(fc?tot.s:saiT)}</b></div><div><span>Saldo final</span><b>${brl(tot.depois)}</b></div></div>
    ${fc?'':`<h2>Posição de cada caixa</h2><table><thead><tr><th>Caixa</th><th>Tipo</th><th class="r">Saldo inicial</th><th class="r">Entradas</th><th class="r">Saídas</th><th class="r">Saldo final</th></tr></thead><tbody>
      ${pos.map(x=>`<tr><td>${esc(x.c.nome)}${x.c.detalhe?`<div class="muted">${esc(x.c.detalhe)}</div>`:''}</td><td>${TIPOCONTA[x.c.tipo]||''}</td><td class="r">${brl(x.antes)}</td><td class="r pos">${brl(x.e)}</td><td class="r neg">${brl(x.s)}</td><td class="r"><b>${brl(x.depois)}</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="2">Total</td><td class="r">${brl(tot.antes)}</td><td class="r">${brl(tot.e)}</td><td class="r">${brl(tot.s)}</td><td class="r">${brl(tot.depois)}</td></tr></tfoot></table>
      <div class="muted">Entradas e saídas por caixa incluem as transferências entre caixas; no resumo do topo elas não entram, porque o dinheiro só mudou de lugar.</div>`}
    ${(()=>{const rec=recebidosPorConta(ini,fim);const cs=(fc?contas.filter(c=>c.id===fc):contas).filter(c=>rec.get(c.id));if(!cs.length)return'';
      const ks=ORDEM.filter(k=>cs.some(c=>rec.get(c.id).tipos[k]));const pend=cs.reduce((a,c)=>a+Object.values(rec.get(c.id).tipos).reduce((b,x)=>b+x.pendente,0),0);
      return `<h2>Recebimentos por forma de pagamento</h2><table><thead><tr><th>Caixa</th>${ks.map(k=>`<th class="r">${TIPOREC[k]}</th>`).join('')}<th class="r">Total recebido</th></tr></thead><tbody>
      ${cs.map(c=>{const r=rec.get(c.id);return `<tr><td>${esc(c.nome)}</td>${ks.map(k=>`<td class="r">${r.tipos[k]?brl(r.tipos[k].valor):'<span class="muted">—</span>'}</td>`).join('')}<td class="r"><b>${brl(r.total)}</b></td></tr>`}).join('')}</tbody>
      ${cs.length>1?`<tfoot><tr><td>Total</td>${ks.map(k=>`<td class="r">${brl(cs.reduce((a,c)=>a+(rec.get(c.id).tipos[k]?.valor||0),0))}</td>`).join('')}<td class="r">${brl(cs.reduce((a,c)=>a+rec.get(c.id).total,0))}</td></tr></tfoot>`:''}</table>
      <div class="muted">Cheque à vista: bom para no dia do recebimento. Cheque a prazo: bom para depois.${pend>0.005?` Inclui ${brl(pend)} em cheques que ainda vão compensar (fora do saldo).`:''}</div>`})()}
    <h2>Lançamentos</h2><table><thead><tr><th>Data</th><th>Descrição</th><th>Cliente / fornecedor</th>${fc?'':'<th>Caixa</th>'}<th class="r">Entrada</th><th class="r">Saída</th><th class="r">Saldo</th></tr></thead><tbody>
      <tr><td></td><td class="muted">Saldo inicial</td><td></td>${fc?'':'<td></td>'}<td></td><td></td><td class="r">${brl(tot.antes)}</td></tr>
      ${movs.map(({m,v,acc})=>`<tr><td class="r" style="text-align:left">${fd(m.data)}</td><td>${esc(m.descricao||'')}${m.categoria?`<div class="muted">${esc(m.categoria)}</div>`:''}</td><td>${m.parceiroId?esc(parcNome(m.parceiroId)):''}</td>
        ${fc?'':`<td>${m.tipo==='transferencia'?esc(contaNome(m.contaId))+' → '+esc(contaNome(m.contaDestinoId)):esc(contaNome(m.contaId))}</td>`}
        <td class="r pos">${v>0?brl(v):''}</td><td class="r neg">${v<0?brl(-v):''}${!v&&m.tipo==='transferencia'?`<span class="muted">transf. ${brl(m.valor)}</span>`:''}</td><td class="r">${brl(acc)}</td></tr>`).join('')||`<tr><td colspan="7" class="muted">Nenhum lançamento no período.</td></tr>`}</tbody>
      <tfoot><tr><td colspan="${fc?3:4}">Saldo final</td><td class="r">${brl(fc?tot.e:entT)}</td><td class="r">${brl(fc?tot.s:saiT)}</td><td class="r">${brl(tot.depois)}</td></tr></tfoot></table>
    <div class="ass"><div>Responsável · 3STRUZA</div><div>Conferido por</div></div></body></html>`;
  verImpresso(titulo,html);
}

/* ---------- Nota promissória: uma por parcela, cada uma numa página ---------- */
// venda: o cliente é o emitente (devedor) e a 3STRUZA o credor; compra: o contrário
const dataLonga=d=>{const [a,m,dd]=d.split('-');return`${+dd} de ${MESES[+m-1].toLowerCase()} de ${a}`};
function promissorias(ids){
  const tits=ids.map(i=>byId('titulos',i)).filter(Boolean).sort((a,b)=>a.vencimento.localeCompare(b.vencimento)||a.parcela-b.parcela);if(!tits.length)return;
  const emp={nome:'3STRUZA',...(cfg().empresa||{})};
  const pessoa=x=>({nome:x.nome||'—',documento:x.documento||'',endereco:[x.endereco,[x.cidade,x.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ')});
  const nota=t=>{const op=t.ref?byId(t.ref.col,t.ref.id):null;const p=pessoa(byId('parceiros',t.parceiroId)||{});const e=pessoa(emp);
    const receber=t.lado==='receber';const dev=receber?p:e,cred=receber?e:p;
    const praca=[emp.cidade,emp.uf].filter(Boolean).join('/');const emis=op?.data||today();
    return`<section class="np"><div class="np-top"><div><div class="np-t">Nota Promissória</div><div class="muted">Nº ${t.parcela||1}/${t.totalParcelas||1}${op?' · '+esc(rotOp(t.ref.col,op)):''}</div></div>
      <div class="np-box"><div><span>Vencimento</span><b>${fd(t.vencimento)}</b></div><div><span>Valor</span><b>${brl(t.valor)}</b></div></div></div>
      <p class="np-txt">No dia <b>${dataLonga(t.vencimento)}</b>, pagarei por esta única via de <b>NOTA PROMISSÓRIA</b> a <b>${esc(cred.nome)}</b>${cred.documento?`, CPF/CNPJ ${esc(cred.documento)}`:''}, ou à sua ordem, a quantia de <b>${esc(porExtenso(num(t.valor)))}</b> (${brl(t.valor)}), em moeda corrente deste país.</p>
      <p><b>Pagável em:</b> ${esc(praca)||'_______________________'}</p>
      <div class="np-grid"><div><b>Emitente (devedor)</b><br>${esc(dev.nome)}<br>CPF/CNPJ: ${esc(dev.documento)||'______________________'}<br>Endereço: ${esc(dev.endereco)||'____________________________________'}</div>
        <div><b>Local e data de emissão</b><br>${esc(praca)||'_______________'}, ${dataLonga(emis)}</div></div>
      <div class="ass"><div>${esc(dev.nome)}<br><span class="muted">assinatura do emitente</span></div></div></section>`};
  const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Nota promissória · 3STRUZA</title><style>${CSS_DOC}
    .np{border:2px solid #1d2330;border-radius:6px;padding:22px 26px;margin-bottom:28px;font-size:14px}.np+.np{break-before:page}
    .np-top{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;border-bottom:1px solid #b9c0cc;padding-bottom:12px}.np-t{font-size:22px;font-weight:800;letter-spacing:.04em;text-transform:uppercase}
    .np-box{display:flex;gap:10px}.np-box div{border:1px solid #1d2330;border-radius:4px;padding:6px 12px;min-width:120px}.np-box span{display:block;font-size:10.5px;text-transform:uppercase;color:#677085}.np-box b{font-size:17px}
    .np-txt{font-size:15px;line-height:1.7;margin:18px 0}.np-grid{display:flex;gap:30px;margin-top:14px}.np-grid div{flex:1;line-height:1.6}.np .ass{margin-top:46px}.np .ass div{max-width:360px;margin-left:auto}</style></head><body>${tits.map(nota).join('')}</body></html>`;
  verImpresso(tits.length>1?`Notas promissórias (${tits.length})`:'Nota promissória',html);
}
export {promissorias,romaneio,recibo,orcamento,reciboAdiant,extratoCaixa,tabItens};
