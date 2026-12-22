import {S} from '../dados.js';
import {UI} from '../estado.js';
import {histBtn} from './historico.js';
import {comissoesMes,tiposParceiro} from '../regras.js';
import {FREQ,SEMANA} from '../forms/equipe.js';
import {brl,esc,fd,fkg,fnum,mShort,num,today} from '../util.js';

/* ---------- Cadastros ---------- */
// material que o cliente compra / o fornecedor vende (grão, moído…), pelo histórico
function matPills(p){const v=tiposParceiro('vendas',p.id),c=tiposParceiro('compras',p.id);
  return [...v.map(t=>`<span class="pill p-ok" title="Cliente de ${esc(t)}">${esc(t)}</span>`),...c.map(t=>`<span class="pill p-info" title="Fornece ${esc(t)}">${esc(t)}</span>`)].join(' ')||'<span class="muted">—</span>'}
const TABS=[['todos','Todos'],['fornecedor','Fornecedores'],['cliente','Clientes'],['vendedor','Vendedores'],['funcionario','Funcionários']];
const tabsHtml=()=>`<div class="seg">${TABS.map(([k,l])=>`<button data-act="cadFiltro" data-v="${k}" class="${UI.cadFiltro===k?'on':''}">${l}</button>`).join('')}</div>`;
// vendedores e funcionários: comissão do mês, salário e próximos pagamentos
function vEquipe(papel){const vend=papel==='vendedor';const mes=today().slice(0,7);
  let rows=S.equipe.filter(e=>e[papel]);
  if(UI.busca){const q=UI.busca.toLowerCase();rows=rows.filter(e=>(e.nome+' '+(e.documento||'')+' '+(e.telefone||'')).toLowerCase().includes(q))}
  rows.sort((a,b)=>(b.ativo!==false)-(a.ativo!==false)||a.nome.localeCompare(b.nome));
  const com=new Map(comissoesMes(mes).map(c=>[c.equipeId,c]));
  const abertoDe=id=>S.titulos.filter(t=>t.lado==='pagar'&&!t.pago&&t.equipeId===id);
  const prox=id=>abertoDe(id).sort((a,b)=>a.vencimento.localeCompare(b.vencimento))[0];
  const head=vend?['Nome','Telefone','Comissão padrão',`Vendido em ${mShort(mes).toLowerCase()} (grão)`,`Comissão de ${mShort(mes).toLowerCase()}`,'A pagar (todos os meses)','']:['Nome','Telefone','Salário','Pagamento','Próximo pagamento','A pagar (todos os meses)',''];
  return{sub:vend?'Vendedores da 3STRUZA: comissão em centavos por kg de PP grão vendido':'Funcionários: salário semanal ou mensal',
    actions:`<button class="btn pri" data-act="novoEquipe" data-v="${papel}">+ Novo ${vend?'vendedor':'funcionário'}</button>`,html:`
  <div class="card"><div class="card-h">${tabsHtml()}<div class="sp"><input class="search" id="busca" placeholder="Buscar nome, CPF, telefone…" value="${esc(UI.busca)}"></div></div>
    <div class="tbl-wrap"><table><thead><tr>${head.map((h,i)=>`<th${i>=2&&i<6&&(vend||i!==3)?' class="r"':''}>${h}</th>`).join('')}</tr></thead><tbody>
    ${rows.map(e=>{const ab=abertoDe(e.id).reduce((a,t)=>a+num(t.valor),0);const c=com.get(e.id);const px=prox(e.id);
      return `<tr class="${e.ativo===false?'muted':''}"><td><b>${esc(e.nome)}</b>${e.ativo===false?' <span class="pill p-grey">Inativo</span>':''}${e.vendedor&&e.funcionario?` <span class="pill p-info">${vend?'Também funcionário':'Também vendedor'}</span>`:''}${e.documento?`<div class="muted" style="font-size:12.5px">CPF ${esc(e.documento)}</div>`:''}</td><td>${esc(e.telefone||'')}</td>
      ${vend?`<td class="r">${num(e.comissaoKg)?fnum(e.comissaoKg,2)+' centavos/kg':'—'}</td><td class="r">${c?fkg(c.kg)+`<div class="muted" style="font-size:12px">${c.vendas} venda(s)</div>`:'—'}</td><td class="r">${c?`<b>${brl(c.valor)}</b><div class="muted" style="font-size:12px">${c.pago?'pago '+brl(c.pago):''}${c.pago&&c.aberto?' · ':''}${c.aberto?'a pagar '+brl(c.aberto):''}</div>`:'—'}</td>`
        :`<td class="r">${num(e.salario)?brl(e.salario):'—'}</td><td>${FREQ[e.freq]||'—'}${e.freq==='semanal'?` <span class="muted">· ${SEMANA[+e.diaPag]||''}</span>`:e.diaPag?` <span class="muted">· dia ${esc(String(e.diaPag))}</span>`:''}</td><td class="r">${px?`${fd(px.vencimento)}<div class="muted" style="font-size:12px">${brl(px.valor)}</div>`:'<span class="muted">nada lançado</span>'}</td>`}
      <td class="r">${ab?brl(ab):'—'}</td>
      <td class="acts">${!vend&&e.ativo!==false?`<button class="btn sm pri" data-act="eqSalario" data-id="${e.id}" title="Lança o salário ${e.freq==='mensal'?'mensal':'semanal'} em Contas a pagar">Lançar salário</button> `:''}<button class="btn sm" data-act="eqPagar" data-id="${e.id}" title="Lança um pagamento avulso (vale, adiantamento, comissão)">Pagamento</button> <button class="btn sm" data-act="editEquipe" data-id="${e.id}">Editar</button> <button class="btn sm danger" data-act="delEquipe" data-id="${e.id}">Excluir</button> ${histBtn('equipe',e.id)}</td></tr>`}).join('')||`<tr><td colspan="7"><div class="empty"><b>Nenhum ${vend?'vendedor':'funcionário'} cadastrado</b>${vend?'Cadastre o vendedor com a comissão padrão em centavos por kg. Na venda de PP grão você escolhe o vendedor e a comissão vai para Contas a pagar.':'Cadastre o funcionário com o salário e se recebe por semana ou por mês. Depois use “Lançar salário” para criar os pagamentos em Contas a pagar.'}</div></td></tr>`}
    </tbody></table></div></div>
  <p class="hint">O relatório de quanto foi pago a cada pessoa (salário, comissão e os dois somados) fica em <button class="link" data-go="relatorios">Relatórios</button>.</p>`};
}
function vCadastros(){
  if(UI.cadFiltro==='vendedor'||UI.cadFiltro==='funcionario')return vEquipe(UI.cadFiltro);
  let rows=S.parceiros.slice();
  if(UI.cadFiltro==='fornecedor')rows=rows.filter(p=>p.fornecedor);
  if(UI.cadFiltro==='cliente')rows=rows.filter(p=>p.cliente);
  if(UI.busca){const q=UI.busca.toLowerCase();rows=rows.filter(p=>(p.nome+' '+(p.documento||'')+' '+(p.cidade||'')+' '+tiposParceiro('vendas',p.id).join(' ')+' '+tiposParceiro('compras',p.id).join(' ')).toLowerCase().includes(q))}
  rows.sort((a,b)=>a.nome.localeCompare(b.nome));
  const resumo=p=>{const c=S.compras.filter(x=>x.parceiroId===p.id),v=S.vendas.filter(x=>x.parceiroId===p.id);return{c,v,ct:c.reduce((a,x)=>a+num(x.total),0),vt:v.reduce((a,x)=>a+num(x.total),0)}};
  return{sub:'Clientes, fornecedores, vendedores e funcionários',actions:`<button class="btn pri" data-act="novoParc">+ Novo cadastro</button>`,html:`
  <div class="card"><div class="card-h">${tabsHtml()}
    <div class="sp"><input class="search" id="busca" placeholder="Buscar nome, CPF/CNPJ, cidade, material…" value="${esc(UI.busca)}"></div></div>
    <div class="tbl-wrap"><table><thead><tr><th>Nome</th><th>Tipo</th><th>CPF / CNPJ</th><th>Contato</th><th>Cidade</th><th>Papel</th><th>Material</th><th class="r">Comprado dele</th><th class="r">Vendido a ele</th><th></th></tr></thead><tbody>
    ${rows.map(p=>{const r=resumo(p);return `<tr><td><button class="link" data-act="verParc" data-id="${p.id}">${esc(p.nome)}</button></td><td>${p.pessoa==='PF'?'Pessoa física':'Empresa'}</td><td class="num muted">${esc(p.documento||'—')}</td><td>${esc(p.telefone||'')}${p.email?`<div class="muted" style="font-size:12.5px">${esc(p.email)}</div>`:''}</td><td>${esc([p.cidade,p.uf].filter(Boolean).join(' / '))}</td>
      <td>${p.fornecedor?'<span class="pill p-info">Fornecedor</span> ':''}${p.cliente?'<span class="pill p-ok">Cliente</span>':''}</td>
      <td>${matPills(p)}</td>
      <td class="r">${r.c.length?brl(r.ct):'—'}</td><td class="r">${r.v.length?brl(r.vt):'—'}</td>
      <td class="acts"><button class="btn sm" data-act="editParc" data-id="${p.id}">Editar</button> <button class="btn sm danger" data-act="delParc" data-id="${p.id}">Excluir</button> ${histBtn('parceiros',p.id)}</td></tr>`}).join('')||`<tr><td colspan="10"><div class="empty"><b>Nenhum cadastro</b>Cadastre empresas ou pessoas físicas. O mesmo cadastro pode ser fornecedor e cliente.</div></td></tr>`}
    </tbody></table></div></div>`};
}

export {vCadastros};
