import {S,byId,cfg,del,put} from './dados.js';
import {MODE,QUEUE,SB} from './sync.js';
import {addDays,addMonths,esc,fnum,nid,num,r2,today} from './util.js';

/* ===================== regras de negócio ===================== */
function saldoConta(id){
  const c=byId('contas',id);let s=num(c?.saldoInicial);
  for(const m of S.movimentos){if(m.pendente)continue; // cheque a compensar ainda não conta no saldo
    if(m.tipo==='entrada'&&m.contaId===id)s+=num(m.valor);
    else if(m.tipo==='saida'&&m.contaId===id)s-=num(m.valor);
    else if(m.tipo==='transferencia'){if(m.contaId===id)s-=num(m.valor);if(m.contaDestinoId===id)s+=num(m.valor)}
  }return r2(s)
}
const saldoTotal=()=>S.contas.filter(c=>c.ativo!==false).reduce((a,c)=>a+saldoConta(c.id),0);
const statusT=t=>t.pago?'pago':(t.vencimento<today()?'atrasado':'aberto');
const STATUS_PILL={pago:['p-ok','Pago'],atrasado:['p-late','Atrasado'],aberto:['p-open','Em aberto']};
function pillT(t){const s=statusT(t);const[k,l]=STATUS_PILL[s];return `<span class="pill ${k}">${t.lado==='receber'&&s==='pago'?'Recebido':l}</span>`}
const EMB={saco:'Saco',bigbag:'Big Bag',granel:'Granel'};
// embalagens cadastradas em Configurações (nome + peso padrão). 'saco' e 'bigbag' são as de sempre;
// uma embalagem removida fica inativa (some das listas, mas os lançamentos antigos mantêm o nome)
function embalagens(todas=false){const c=cfg();
  const l=Array.isArray(c.embalagens)&&c.embalagens.length?c.embalagens:[{id:'saco',nome:'Saco',peso:num(c.pesoSaco)||25},{id:'bigbag',nome:'Big Bag',peso:num(c.pesoBag)||1000}];
  return todas?l:l.filter(e=>e.ativo!==false)}
const embNome=k=>k==='granel'?'Granel':(embalagens(true).find(e=>e.id===k)?.nome||EMB[k]||k||'—');
const embPeso=k=>k==='granel'?0:num(embalagens(true).find(e=>e.id===k)?.peso);
// opções do select de embalagem (inclui a atual, mesmo se inativa, e sempre o granel)
const embOpts=sel=>{const l=embalagens();const at=sel&&sel!=='granel'&&!l.some(e=>e.id===sel)?embalagens(true).filter(e=>e.id===sel):[];
  return [...l,...at].map(e=>`<option value="${e.id}" ${e.id===sel?'selected':''}>${esc(e.nome)}${num(e.peso)?' · '+fnum(e.peso)+' kg':''}</option>`).join('')+`<option value="granel" ${sel==='granel'?'selected':''}>Granel</option>`};
const embPadrao=()=>{const l=embalagens();return l.find(e=>e.id==='bigbag')||l[l.length-1]||{id:'granel',peso:0}};
// comissão do vendedor: só sobre o PP grão (granulado), em centavos por kg
const ehGrao=tipo=>/gr[aã]o|granul/i.test(tipo||'');
const kgGrao=itens=>r2((itens||[]).filter(i=>ehGrao(i.tipo)).reduce((a,i)=>a+num(i.kg),0));
const valorComissao=(kg,centavos)=>r2(num(kg)*num(centavos)/100);
// conta a pagar da comissão de uma venda (fica fora das parcelas da venda)
const comissaoTit=vendaId=>S.titulos.find(t=>t.ref?.comissao&&t.ref.id===vendaId);
// situação da comissão: paga, lançada (em contas a pagar) ou a lançar
function statusComissao(v){const c=v.comissao;if(!c||!num(c.valor))return null;const t=comissaoTit(v.id);
  return{...c,tit:t,paga:!!t?.pago,pagaEm:t?.pagoEm||'',st:t?.pago?'paga':t?'lancada':'alancar'}}
// comissões das vendas do mês, por vendedor
function comissoesMes(mes){const m=new Map();
  S.vendas.filter(v=>(v.data||'').slice(0,7)===mes).forEach(v=>{const s=statusComissao(v);if(!s||!s.equipeId)return;
    const e=m.get(s.equipeId)||{equipeId:s.equipeId,vendas:0,kg:0,valor:0,pago:0,aberto:0};e.vendas++;e.kg+=num(s.kg);e.valor+=num(s.valor);
    if(s.paga)e.pago+=num(s.tit.valorPago||s.valor);else e.aberto+=num(s.valor);m.set(s.equipeId,e)});
  return[...m.values()].map(e=>({...e,kg:r2(e.kg),valor:r2(e.valor),pago:r2(e.pago),aberto:r2(e.aberto)}))}
const FORMA={dinheiro:'Dinheiro',pix:'PIX',cheque:'Cheque',cartao:'Cartão de crédito',permuta:'Troca / Permuta',credito:'Crédito (a prazo)',pixprazo:'PIX a prazo',promissoria:'Promissória',misto:'Vários',adiantamento:'Adiantamento do cliente',troca:'Troca de cheque devolvido'};
// formas que não aparecem para escolher: são definidas pelo próprio lançamento
const FORMA_AUTO=new Set(['misto','adiantamento','pixprazo','promissoria','troca']);
// linhas de pagamento a prazo dentro de uma venda/compra à vista: não entram no caixa, viram conta a receber/pagar
const MEIO_PRAZO={pixprazo:'PIX a prazo',promissoria:'Promissória'};const PRAZO_DE={pixprazo:'pix',promissoria:'promissoria'};
const MEIO={dinheiro:'Dinheiro',pix:'PIX',cheque:'Cheque',cartao:'Cartão de crédito'};const AVISTA=new Set(['dinheiro','pix','cheque','cartao','misto']);
// como as parcelas a prazo serão pagas
const PRAZO={pix:'PIX a prazo',promissoria:'Promissória'};
const TIPOCONTA={banco:'Banco · C/C',gaveta:'Físico · Gaveta',credito:'Crédito com terceiro'};
const stockKey=it=>[it.tipo,it.cor,it.embalagem,it.embalagem==='granel'?0:num(it.pesoUn)].join('|');

function estoque(){
  const m=new Map();
  const ensure=it=>{const k=stockKey(it);if(!m.has(k))m.set(k,{key:k,tipo:it.tipo,cor:it.cor,embalagem:it.embalagem,pesoUn:it.embalagem==='granel'?0:num(it.pesoUn),kg:0,un:0});return m.get(k)};
  S.compras.forEach(c=>(c.itens||[]).forEach(it=>{const e=ensure(it);e.kg+=num(it.kg);e.un+=num(it.qtd)}));
  S.ajustes.forEach(a=>{const e=ensure(a);const s=a.sentido==='saida'?-1:1;e.kg+=s*num(a.kg);e.un+=s*num(a.qtd)});
  S.vendas.forEach(v=>(v.itens||[]).forEach(it=>{const e=ensure(it);e.kg-=num(it.kg);e.un-=num(it.qtd)}));
  const cm=custosMedios();
  const rows=[...m.values()].map(e=>{e.custoKg=custoItem(cm,e);e.valor=e.kg*e.custoKg;return e});
  rows.sort((a,b)=>a.tipo.localeCompare(b.tipo)||a.cor.localeCompare(b.cor)||a.embalagem.localeCompare(b.embalagem)||a.pesoUn-b.pesoUn);
  return rows;
}
// custo médio por kg de cada material + cor, MÓVEL (como no estoque de verdade): cada entrada com custo
// (compra ou ajuste com custo/kg) refaz a média do que está em estoque; a saída (venda, ajuste de saída) tira kg
// pela média daquele momento, sem mexer na média. Assim o material caro que já foi vendido deixa de pesar no
// custo do que sobrou. Devolve a média de hoje por 'tipo|cor' e por 'tipo' (cor que nunca foi comprada; nunca
// uma média geral misturando grão e moído) e, em .venda, o custo de cada item de venda na data em que saiu.
function custosMedios(){
  const ev=[];
  S.compras.forEach(c=>(c.itens||[]).forEach(it=>ev.push({d:c.data||'',t:num(c.criadoEm),s:0,it,kg:num(it.kg),p:num(it.precoKg)})));
  S.ajustes.forEach(a=>{const sai=a.sentido==='saida';ev.push({d:a.data||'',t:num(a.criadoEm),s:sai?1:0,it:a,kg:num(a.kg),p:sai?0:num(a.custoKg)})});
  S.vendas.forEach(v=>(v.itens||[]).forEach((it,i)=>ev.push({d:v.data||'',t:num(v.criadoEm),s:1,it,kg:num(it.kg),vk:v.id+'#'+i})));
  // por dia: primeiro o que entrou, depois o que saiu
  ev.sort((a,b)=>a.d.localeCompare(b.d)||a.s-b.s||a.t-b.t);
  const st=new Map(),venda=new Map();const get=k=>{if(!st.has(k))st.set(k,{q:0,m:0});return st.get(k)};
  const entra=(e,kg,p)=>{if(!p){if(e.m)e.q+=kg;return} // entrada sem custo: soma pela média atual (sem média ainda, fica de fora)
    if(e.q<=0){e.m=p;e.q+=kg}else{e.m=(e.q*e.m+kg*p)/(e.q+kg);e.q+=kg}};
  ev.forEach(x=>{if(!x.it.tipo)return;const ec=get(x.it.tipo+'|'+x.it.cor),et=get(x.it.tipo);
    if(x.s){if(x.vk)venda.set(x.vk,{k:x.it.tipo+'|'+x.it.cor,c:ec.m||et.m});ec.q-=x.kg;et.q-=x.kg}else{entra(ec,x.kg,x.p);entra(et,x.kg,x.p)}});
  const out=new Map();st.forEach((e,k)=>{if(e.m)out.set(k,e.m)});out.venda=venda;return out}
// custo/kg do item; com a venda (e a posição do item) usa o custo médio da data da venda
const custoItem=(cm,it,v,i)=>{const h=v&&v.id&&cm.venda?.get(v.id+'#'+i);return(h&&h.k===it.tipo+'|'+it.cor&&h.c)||cm.get(it.tipo+'|'+it.cor)||cm.get(it.tipo)||0};
// desconto da venda/orçamento: valor em R$ abatido do total dos itens (o.desconto); o.total já vem com ele descontado
const brutoItens=o=>r2((o.itens||[]).reduce((a,i)=>a+num(i.kg)*num(i.precoKg),0));
// fator que leva o preço de cada item ao preço com desconto (1 = sem desconto), rateado pelo valor dos itens
const fatorDesc=o=>{const d=num(o.desconto),b=brutoItens(o);return d>0&&b>0?Math.max(0,(b-d)/b):1};
// peso, valor e preço médio de cada tipo de material (grão, moído…) nas compras ou vendas dadas
function porMaterial(ops){const m=new Map();ops.forEach(o=>{const fx=fatorDesc(o);(o.itens||[]).forEach(it=>{if(!it.tipo)return;const e=m.get(it.tipo)||{tipo:it.tipo,kg:0,total:0,ids:new Set()};e.kg+=num(it.kg);e.total+=num(it.kg)*num(it.precoKg)*fx;e.ids.add(o.id);m.set(it.tipo,e)})});
  return [...m.values()].map(e=>({tipo:e.tipo,kg:e.kg,total:r2(e.total),qtd:e.ids.size,medio:e.kg?e.total/e.kg:0})).sort((a,b)=>b.total-a.total||a.tipo.localeCompare(b.tipo))}
// tipos de material que o parceiro já comprou ou vendeu com a gente
const tiposParceiro=(col,pid)=>[...new Set(S[col].filter(x=>x.parceiroId===pid).flatMap(x=>(x.itens||[]).map(i=>i.tipo).filter(Boolean)))];
// custo estimado e margem de uma venda (custo médio do material)
function margemVenda(v,cm=custosMedios()){let mat=0,semCusto=false;(v.itens||[]).forEach((it,i)=>{const c=custoItem(cm,it,v,i);if(!c)semCusto=true;mat+=num(it.kg)*c});
  const frete=v.frete?.tipo==='cif'?num(v.frete.valor):0,imposto=r2(num(v.total)*num(v.impostoPct)/100);
  const custo=r2(mat+frete+imposto);return{custo,custoMat:r2(mat),frete,imposto,margem:r2(num(v.total)-custo),semCusto}}
const ultImposto=()=>{const v=S.vendas.slice().sort((a,b)=>(b.criadoEm||0)-(a.criadoEm||0)).find(v=>num(v.impostoPct));return v?fnum(v.impostoPct,2):''};
const FRETE={nenhum:'Sem frete',cif:'CIF · por nossa conta',fob:'FOB · por conta do cliente'};
// estoque disponível por material + cor (todas as embalagens somadas)
function dispMat(tipo,cor,ignoreVendaId){let kg=0;const ok=x=>x.tipo===tipo&&x.cor===cor;
  S.compras.forEach(c=>(c.itens||[]).forEach(x=>{if(ok(x))kg+=num(x.kg)}));
  S.ajustes.forEach(a=>{if(ok(a))kg+=(a.sentido==='saida'?-1:1)*num(a.kg)});
  S.vendas.forEach(v=>{if(v.id===ignoreVendaId)return;(v.itens||[]).forEach(x=>{if(ok(x))kg-=num(x.kg)})});
  return r2(kg)}
function faltaEstoque(its,ignoreVendaId){const pede=new Map();its.forEach(i=>{const k=i.tipo+'|'+i.cor;pede.set(k,(pede.get(k)||0)+num(i.kg))});
  return[...pede].map(([k,kg])=>{const[tipo,cor]=k.split('|');return{tipo,cor,pede:r2(kg),tem:dispMat(tipo,cor,ignoreVendaId)}}).filter(x=>x.pede>x.tem+0.005)}
// próximo número de compra/venda: consulta o banco para não repetir quando duas pessoas lançam juntas
async function proximoNumero(col){let mx=Math.max(0,...S[col].map(x=>num(x.numero)));
  if(MODE==='supa'&&navigator.onLine){try{const r=await SB.from('docs').select('n:data->numero').eq('col',col).order('data->numero',{ascending:false,nullsFirst:false}).limit(1);
    if(!r.error&&r.data&&r.data[0])mx=Math.max(mx,num(r.data[0].n))}catch(e){}}
  for(const op of QUEUE)if(op.col===col&&op.t==='put')mx=Math.max(mx,num(op.data?.numero));
  return mx+1}
// número da venda: data invertida + sequência do dia (ex.: 20261027/001)
// vendas antigas sem seqDia recebem a posição no dia pela ordem do número
function seqDia(v){if(num(v.seqDia))return num(v.seqDia);
  const usados=new Set(S.vendas.filter(x=>x.data===v.data&&num(x.seqDia)).map(x=>num(x.seqDia)));
  const antigas=S.vendas.filter(x=>x.data===v.data&&!num(x.seqDia)).sort((a,b)=>num(a.numero)-num(b.numero));
  let n=0;for(const x of antigas){n++;while(usados.has(n))n++;if(x.id===v.id)return n}
  n++;while(usados.has(n))n++;return n}
const proximoSeqDia=(data,ignoreId)=>Math.max(0,...S.vendas.filter(x=>x.data===data&&x.id!==ignoreId).map(seqDia))+1;
const codVenda=v=>v?String(v.data||'').replace(/-/g,'')+'/'+String(seqDia(v)).padStart(3,'0'):'';
// rótulo de compra/venda: venda usa o código com data, compra o número
const rotOp=(col,o)=>col==='vendas'?'Venda '+codVenda(o):col==='orcamentos'?'Orçamento nº '+(o?.numero??''):col==='adiantamentos'?(o?.tipo==='devolucao'?'Devolução de adiantamento':'Adiantamento')+' nº '+(o?.numero??''):'Compra #'+(o?.numero??'');
// nome do registro de origem para as mensagens ("edite ou exclua a venda")
const NOMEOP={compras:'a compra',vendas:'a venda',orcamentos:'o orçamento',adiantamentos:'o adiantamento'};
/* ---- adiantamentos de clientes ----
   O cliente adianta dinheiro (entra no caixa) e fica com crédito. O crédito é usado depois como
   abatimento numa venda (campo usoAdiant da venda) ou devolvido (adiantamento tipo devolucao). */
function creditoCliente(pid,ignoreVendaId){let s=0;
  S.adiantamentos.forEach(a=>{if(a.parceiroId===pid)s+=(a.tipo==='devolucao'?-1:1)*num(a.valor)});
  S.vendas.forEach(v=>{if(v.parceiroId===pid&&v.id!==ignoreVendaId)s-=num(v.usoAdiant)});
  // crédito usado para cobrir cheques que voltaram (troca de cheques devolvidos)
  (S.trocas||[]).forEach(t=>{if(t.parceiroId===pid)s-=num(t.usoCredito)});
  return r2(s)}
// saldo de crédito de todos os clientes que têm algum movimento de adiantamento
function creditosClientes(){const ids=new Set([...S.adiantamentos.map(a=>a.parceiroId),...S.vendas.filter(v=>num(v.usoAdiant)).map(v=>v.parceiroId),...(S.trocas||[]).filter(t=>num(t.usoCredito)).map(t=>t.parceiroId)]);
  return[...ids].map(id=>{const ad=S.adiantamentos.filter(a=>a.parceiroId===id);const soma=t=>r2(ad.filter(a=>(a.tipo||'entrada')===t).reduce((x,a)=>x+num(a.valor),0));
    return{id,recebido:soma('entrada'),devolvido:soma('devolucao'),usado:r2(S.vendas.filter(v=>v.parceiroId===id).reduce((x,v)=>x+num(v.usoAdiant),0)+(S.trocas||[]).filter(t=>t.parceiroId===id).reduce((x,t)=>x+num(t.usoCredito),0)),saldo:creditoCliente(id)}})}
// orçamento: aberto, vencido (passou da validade) ou vendido (virou venda que ainda existe)
function statusOrc(o,hoje=today()){if(o.vendaId&&S.vendas.some(v=>v.id===o.vendaId))return'vendido';return o.validade&&o.validade<hoje?'vencido':'aberto'}
function linked(refId){
  const tit=S.titulos.filter(t=>t.ref?.id===refId&&!t.ref.comissao); // a comissão do vendedor não é parcela da venda
  const tids=new Set(tit.map(t=>t.id));
  const mov=S.movimentos.filter(m=>m.ref?.id===refId||tids.has(m.ref?.id));
  return{tit,mov};
}
async function removeLinked(refId){const{tit,mov}=linked(refId);for(const m of mov)await del('movimentos',m.id);for(const t of tit)await del('titulos',t.id)}
// remove a comissão de uma venda (e o pagamento dela no caixa)
async function removeComissao(vendaId){const t=comissaoTit(vendaId);if(!t)return;for(const m of S.movimentos.filter(m=>m.ref?.col==='titulos'&&m.ref.id===t.id))await del('movimentos',m.id);await del('titulos',t.id)}
// contas recorrentes que renovam sozinhas: mantém 12 meses lançados à frente (id fixo evita duplicar entre usuários)
let renovando=false;
async function renovar(){if(renovando)return;renovando=true;
  try{const grupos=new Map();S.titulos.forEach(t=>{if(t.renova){const g=grupos.get(t.grupo)||[];g.push(t);grupos.set(t.grupo,g)}});
    const lim=addMonths(today(),11);
    for(const[g,ts]of grupos){const prim=ts.reduce((a,t)=>t.parcela<a.parcela?t:a);let ult=ts.reduce((a,t)=>t.parcela>a.parcela?t:a);
      const ate=prim.freq==='semanal'?addDays(today(),56):lim; // semanal: 8 semanas à frente
      while(ult.vencimento<ate){const k=ult.parcela+1;const{pago,pagoEm,valorPago,movimentoId,contaId,pagamentos,restoId,valorOriginal,restoDe,...b}=ult;
        const nv={...b,id:g+'-'+k,parcela:k,vencimento:prim.freq==='semanal'?addDays(prim.vencimento,7*(k-prim.parcela)):addMonths(prim.vencimento,k-prim.parcela),valor:num(ult.valorOriginal)||num(ult.valor),pago:false,criadoEm:Date.now()};
        if(!byId('titulos',nv.id))await put('titulos',nv);ult=nv}}}
  finally{renovando=false}}
// caixa previsto: saldo de hoje + contas a receber − contas a pagar em aberto, dia a dia.
// Contas atrasadas entram no dia de hoje (ainda podem ser pagas/recebidas).
function caixaPrevisto(dias=30,hoje=today()){
  const fim=addDays(hoje,dias);const porDia=new Map();
  for(const t of S.titulos){if(t.pago)continue;const d=t.vencimento<hoje?hoje:t.vencimento;if(d>fim)continue;
    const x=porDia.get(d)||{ent:0,sai:0,atras:0};const v=num(t.valor);if(t.lado==='receber')x.ent+=v;else x.sai+=v;if(t.vencimento<hoje)x.atras++;porDia.set(d,x)}
  // cheques a compensar entram no dia do vencimento (vencidos e não confirmados, hoje)
  for(const m of S.movimentos){if(!m.pendente||m.devolvido)continue;const vc=m.venceEm||m.cheque?.bomPara||m.data;const d=vc<hoje?hoje:vc;if(d>fim)continue;
    const x=porDia.get(d)||{ent:0,sai:0,atras:0};if(m.tipo==='saida')x.sai+=num(m.valor);else x.ent+=num(m.valor);if(vc<hoje)x.atras++;porDia.set(d,x)}
  let saldo=saldoTotal();const out=[];
  for(let i=0;i<=dias;i++){const d=addDays(hoje,i);const x=porDia.get(d)||{ent:0,sai:0,atras:0};saldo+=x.ent-x.sai;out.push({data:d,ent:r2(x.ent),sai:r2(x.sai),atras:x.atras,saldo:r2(saldo)})}
  return out}
// vendas dos últimos meses: total em R$, kg e quantidade de vendas
function vendasPorMes(meses,ate=today().slice(0,7)){const out=[];
  for(let i=meses-1;i>=0;i--){const m=addMonths(ate+'-01',-i).slice(0,7);const vs=S.vendas.filter(v=>(v.data||'').slice(0,7)===m);
    out.push({mes:m,total:r2(vs.reduce((a,v)=>a+num(v.total),0)),kg:vs.reduce((a,v)=>a+num(v.totalKg),0),qtd:vs.length})}
  return out}
function genTitulos(base,modo,n,valor,venc){
  const grupo=nid();const out=[];
  if(modo==='unica'){out.push({...base,id:nid(),modo,grupo,parcela:1,totalParcelas:1,vencimento:venc,valor:r2(valor),pago:false})}
  else if(modo==='recorrente'){const sem=base.freq==='semanal';for(let i=0;i<n;i++)out.push({...base,id:nid(),modo,grupo,parcela:i+1,totalParcelas:n,vencimento:sem?addDays(venc,7*i):addMonths(venc,i),valor:r2(valor),pago:false})}
  else{const parc=Math.floor(valor/n*100)/100;let acc=0;for(let i=0;i<n;i++){const v=i===n-1?r2(valor-acc):parc;acc=r2(acc+parc);out.push({...base,id:nid(),modo,grupo,parcela:i+1,totalParcelas:n,vencimento:addMonths(venc,i),valor:v,pago:false})}}
  return out;
}

export {embalagens,embNome,embPeso,embOpts,embPadrao,ehGrao,kgGrao,valorComissao,comissaoTit,statusComissao,comissoesMes,removeComissao,MEIO_PRAZO,PRAZO_DE,PRAZO,brutoItens,fatorDesc,saldoConta,saldoTotal,statusT,STATUS_PILL,pillT,EMB,FORMA,FORMA_AUTO,NOMEOP,creditoCliente,creditosClientes,statusOrc,MEIO,AVISTA,TIPOCONTA,stockKey,estoque,custosMedios,custoItem,porMaterial,tiposParceiro,margemVenda,ultImposto,FRETE,dispMat,faltaEstoque,proximoNumero,seqDia,proximoSeqDia,codVenda,rotOp,linked,removeLinked,renovando,renovar,genTitulos,caixaPrevisto,vendasPorMes};
