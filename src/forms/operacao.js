import {comCheque,parear} from '../cheques.js';
import {S,byId,cfg,del,equipeNome,parcNome,put} from '../dados.js';
import {equipeAtiva,equipeOpts} from './equipe.js';
import {formBaixa} from './titulo.js';
import {pgBox,pgCollect,pgInit,pgMount,pgTxt} from './pagamento.js';
import {parcFields} from './parceiro.js';
import {ask,contaOpts,defaultConta,fv,modal,opt,toast} from '../modal.js';
import {MEIO_PRAZO,PRAZO_DE,PRAZO,AVISTA,embOpts,embPadrao,embPeso,ehGrao,kgGrao,valorComissao,comissaoTit,removeComissao,FORMA,FORMA_AUTO,FRETE,MEIO,creditoCliente,custosMedios,dispMat,faltaEstoque,genTitulos,linked,margemVenda,proximoNumero,removeLinked,ultImposto,seqDia,proximoSeqDia,codVenda,rotOp} from '../regras.js';
import {$,addDays,addMonths,brl,esc,fd,fkg,fnum,nid,num,r2,today} from '../util.js';

/* --- compra / venda / orçamento ---
   O orçamento usa o mesmo formulário da venda, sem pagamento: não mexe no estoque nem no caixa.
   pre.orcId abre uma venda nova já preenchida com o orçamento. */
function formOp(col,id,pre={}){
  const isC=col==='compras',isO=col==='orcamentos';const c=cfg();
  const orc=!id&&pre.orcId?byId('orcamentos',pre.orcId):null;
  const o=id?byId(col,id):orc?{data:today(),forma:'pix',parceiroId:orc.parceiroId,itens:orc.itens,frete:orc.frete,desconto:orc.desconto,descontoPct:orc.descontoPct,impostoPct:orc.impostoPct,margemAlvo:orc.margemAlvo,obs:orc.obs,parcelas:1,primeiroVenc:addDays(today(),30)}
    :{data:today(),forma:'pix',itens:[{tipo:c.tipos[0],cor:c.cores[0],embalagem:embPadrao().id,qtd:1,pesoUn:embPadrao().peso,kg:embPadrao().peso,precoKg:''}],parcelas:1,primeiroVenc:addDays(today(),30),...(isO?{validade:addDays(today(),7)}:{})};
  const nome=isC?'compra':isO?'orçamento':'venda';
  const parcs=S.parceiros.slice().sort((a,b)=>(isC?(b.fornecedor-a.fornecedor):(b.cliente-a.cliente))||a.nome.localeCompare(b.nome));
  let itens=(o.itens||[]).map(i=>({...i}));
  const hasPaid=id&&linked(id).tit.some(t=>t.pago);
  // pagamento à vista (ou entrada) pode sair/entrar de várias contas
  const pags=pgInit(o);const forma0=o.forma==='misto'||MEIO_PRAZO[o.forma]?(pags.find(p=>MEIO[p.meio])?.meio||'pix'):o.forma==='adiantamento'?'pix':o.forma;
  const form=modal((id?'Editar ':isO?'Novo ':'Nova ')+nome+(id?' '+(isC?'#'+o.numero:isO?'nº '+o.numero:codVenda(o)):orc?' do orçamento nº '+orc.numero:''),`
    ${hasPaid?`<div class="banner">Esta operação tem parcelas já ${isC?'pagas':'recebidas'}. Elas são mantidas ao salvar; se mudar o total ou o número de parcelas, só as parcelas em aberto são recalculadas.</div>`:''}
    <div class="row"><label class="fl">Data<input type="date" name="data" id="oData" value="${o.data}"></label>
      <label class="fl">${isC?'Fornecedor':'Cliente'}<select name="parceiroId" id="oParc"><option value="">Selecione…</option>${parcs.map(p=>`<option value="${p.id}" ${p.id===o.parceiroId?'selected':''}>${esc(p.nome)}${(isC?p.fornecedor:p.cliente)?'':(isC?' (cliente)':' (fornecedor)')}</option>`).join('')}<option value="__novo">+ Cadastrar novo…</option></select></label></div>
    <div class="box" id="novoParc" hidden><b style="font-size:14px">Novo cadastro</b>${parcFields({},'np_')}<span class="hint">Você completa telefone, endereço e outros dados depois em Clientes e fornecedores.</span></div>
    <div><div class="hint" style="margin-bottom:6px;font-weight:600">Itens</div><div class="tbl-wrap"><table class="items"><thead><tr><th style="min-width:150px">Tipo de material</th><th style="min-width:110px">Cor</th><th style="min-width:110px">Embalagem</th><th style="min-width:70px">Qtd.</th><th style="min-width:86px">Peso emb. (kg)</th><th style="min-width:96px">Peso total (kg)</th><th style="min-width:92px">${isC?'Preço':'Valor'} R$/kg</th><th class="r" style="min-width:100px">Subtotal</th><th></th></tr></thead><tbody id="itRows"></tbody></table></div>
      <button type="button" class="btn sm" id="addIt" style="margin-top:6px">+ Adicionar item</button></div>
    ${isC?'':`<div class="box"><div class="hint" style="font-weight:600">Desconto</div>
      <div class="row"><label class="fl">Desconto na ${isO?'proposta':'venda'}<input name="desconto" id="oDesc" inputmode="decimal" value="${num(o.descontoPct)?fnum(o.descontoPct,2):num(o.desconto)?fnum(o.desconto):''}" placeholder="0"></label>
        <label class="fl">Em<select name="descTipo" id="oDescTipo"><option value="rs" ${num(o.descontoPct)?'':'selected'}>R$ (valor)</option><option value="pct" ${num(o.descontoPct)?'selected':''}>% do total</option></select></label></div>
      <span class="hint" id="descHint">Abatido do total dos itens. O cliente paga o total com desconto, e o lucro e o preço médio já consideram o desconto.</span></div>`}
    <div class="total-line" id="totLine"></div>
    ${isC?'':`<div class="box"><div class="hint" style="font-weight:600">Frete</div>
      <div class="opts">${Object.entries(FRETE).map(([k,l])=>`<label><input type="radio" name="freteTipo" value="${k}" ${(o.frete?.tipo||'nenhum')===k?'checked':''}>${l}</label>`).join('')}</div>
      <div id="frBox" style="display:flex;flex-direction:column;gap:10px">
        <div class="row"><label class="fl">Valor do frete (R$)<input name="freteValor" id="frValor" inputmode="decimal" value="${num(o.frete?.valor)?fnum(o.frete.valor):''}" placeholder="0,00"></label>
          <label class="fl" id="frContaL">Frete pago pela conta<select name="freteConta" id="frConta"><option value="">Não lançar no caixa agora</option>${contaOpts(o.frete?.contaId??'')}</select></label></div>
        <div class="row"><label class="fl">Transportadora<input name="freteTransp" value="${esc(o.frete?.transportadora||'')}"></label><label class="fl">Placa<input name="fretePlaca" value="${esc(o.frete?.placa||'')}"></label><label class="fl">Motorista<input name="freteMotorista" value="${esc(o.frete?.motorista||'')}"></label></div>
        <span class="hint" id="frHint"></span></div></div>
    <div class="box"><div class="hint" style="font-weight:600">Impostos e lucro</div>
      <div class="row"><label class="fl">Impostos (% sobre a venda)<input name="impostoPct" id="oImp" inputmode="decimal" value="${o.impostoPct!=null&&o.impostoPct!==''?fnum(o.impostoPct,2):(ultImposto()||'')}" placeholder="0"></label>
        <label class="fl">Margem desejada (%)<input name="margemAlvo" id="oMargem" inputmode="decimal" value="${o.margemAlvo!=null&&o.margemAlvo!==''?fnum(o.margemAlvo,2):''}" placeholder="Ex.: 20"></label></div>
      <div id="lucroBox"></div></div>`}
    ${col==='vendas'?(()=>{const cm=o.comissao||{};const tc=id?comissaoTit(id):null;const vs=equipeAtiva('vendedor');return `<div class="box" id="comBox"><div class="hint" style="font-weight:600">Comissão do vendedor (só sobre o PP grão)</div>
      ${tc?.pago?`<div class="banner" style="margin:0">Comissão já paga em ${fd(tc.pagoEm)} (${brl(tc.valorPago||tc.valor)}). Para mudar o vendedor ou o valor, estorne o pagamento em Contas a pagar.</div>`:''}
      ${vs.length||cm.equipeId?`<div class="row"><label class="fl">Vendedor<select name="comVend" id="comVend">${equipeOpts(cm.equipeId||'','vendedor','Sem comissão')}</select></label>
        <label class="fl">Centavos por kg de grão<input name="comCent" id="comCent" inputmode="decimal" value="${num(cm.centavosKg)?fnum(cm.centavosKg,2):''}" placeholder="Ex.: 5"></label></div>
      <div class="row" id="comRow2"><label class="fl">Pagar a comissão em<input type="date" name="comData" id="comData" value="${cm.pagarEm||addDays(addMonths((o.data||today()).slice(0,7)+'-01',1),4)}"></label>
        <div class="fl" style="justify-content:flex-end"><label style="display:flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" name="comLancar" ${cm.equipeId?(cm.lancar!==false||tc?'checked':''):'checked'}> Lançar já em Contas a pagar ao salvar a venda</label></div></div>
      <span class="hint" id="comHint"></span>`:`<span class="hint">Nenhum vendedor cadastrado. Cadastre em <button type="button" class="link" data-go="cadastros" data-v="vendedor">Cadastros → Vendedores</button>.</span>`}</div>`})():''}
    ${isO?`<div class="box"><div class="hint" style="font-weight:600">Condições do orçamento</div>
      <div class="row"><label class="fl">Válido até<input type="date" name="validade" value="${o.validade||''}"></label><label class="fl">Condição de pagamento<input name="condicao" value="${esc(o.condicao||'')}" placeholder="Ex.: PIX à vista na retirada"></label></div>
      <span class="hint">O orçamento não mexe no estoque nem no caixa. Quando o cliente pagar, use “Virar venda” na lista de orçamentos.</span></div>`:''}
    ${isC||isO?'':`<div class="box" id="adBox" hidden><div class="hint" style="font-weight:600">Crédito do cliente (adiantamento)</div>
      <div class="row"><label class="fl">Usar nesta venda (R$)<input name="usoAdiant" id="oUso" inputmode="decimal" value="${num(o.usoAdiant)?fnum(o.usoAdiant):''}" placeholder="0,00"></label>
        <div class="fl" style="justify-content:flex-end"><button type="button" class="btn sm" id="usoTudo">Usar o máximo</button></div></div><span class="hint" id="adHint"></span></div>`}
    <div ${isO?'hidden':''}><div class="hint" style="margin-bottom:6px;font-weight:600">Forma de pagamento</div><div class="opts">${Object.entries(FORMA).filter(([k])=>!FORMA_AUTO.has(k)).map(([k,l])=>`<label><input type="radio" name="forma" value="${k}" ${forma0===k?'checked':''}>${l}</label>`).join('')}</div></div>
    <div class="box" id="fpConta" ${isO?'hidden':''}>${pgBox(isC?'Como foi pago (sai de qual conta)':'Como o cliente pagou (entra em qual conta)')}</div>
    <div class="box" id="fpCred"><div class="row"><label class="fl">Entrada à vista (R$, opcional)<input name="entrada" id="oEntrada" inputmode="decimal" value="${num(o.entrada)?fnum(o.entrada):''}" placeholder="0"></label><label class="fl">Parcelas<input name="parcelas" id="oParcelas" inputmode="numeric" value="${o.parcelas||1}"></label><label class="fl">1º vencimento<input type="date" name="primeiroVenc" id="oVenc" value="${o.primeiroVenc||addDays(today(),30)}"></label></div>
      <div><div class="hint" style="margin-bottom:6px;font-weight:600">${isC?'Como a 3STRUZA vai pagar as parcelas':'Como o cliente vai pagar as parcelas'}</div><div class="opts">${Object.entries(PRAZO).map(([k,l])=>`<label><input type="radio" name="prazoMeio" value="${k}" ${(o.prazoMeio||(id&&o.forma==='credito'?'':'pix'))===k?'checked':''}>${l}</label>`).join('')}</div></div><div class="hint" id="credPrev"></div></div>
    <div class="box" id="fpPerm"><label class="fl">O que foi dado/recebido em troca<input name="permutaDesc" id="oPerm" value="${esc(o.permutaDesc||'')}" placeholder="Ex.: 2 big bags de PP preto moído"></label><span class="hint">Troca/permuta não movimenta o caixa. Se o material dado em troca saiu do estoque, lance também a venda/ajuste correspondente.</span></div>
    <label class="fl">Observações<textarea name="obs" id="oObs">${esc(o.obs||'')}</textarea></label>`,
  {wide:true,onMount:f=>{
    const tb=$('#itRows');
    const drawRows=()=>{tb.innerHTML=itens.map((it,i)=>{const av=!isC?dispMat(it.tipo,it.cor,id):null;return `<tr data-i="${i}">
      <td data-l="Tipo de material"><select data-k="tipo">${opt(c.tipos,it.tipo)}</select></td><td data-l="Cor"><select data-k="cor">${opt(c.cores,it.cor)}</select></td>
      <td data-l="Embalagem"><select data-k="embalagem">${embOpts(it.embalagem)}</select></td>
      <td data-l="Qtd."><input data-k="qtd" inputmode="decimal" value="${it.embalagem==='granel'?'':fnum(num(it.qtd))}" ${it.embalagem==='granel'?'disabled':''}></td>
      <td data-l="Peso emb. (kg)"><input data-k="pesoUn" inputmode="decimal" value="${it.embalagem==='granel'?'':fnum(num(it.pesoUn))}" ${it.embalagem==='granel'?'disabled':''}></td>
      <td data-l="Peso total (kg)"><input data-k="kg" inputmode="decimal" value="${fnum(num(it.kg))}">${av!==null?`<div class="avail ${av<num(it.kg)?'low':''}">Em estoque: ${fkg(av)}<span class="muted"> (${esc(it.tipo)} ${esc(it.cor)}, todas as embalagens)</span></div>`:''}</td>
      <td data-l="R$/kg"><input data-k="precoKg" inputmode="decimal" value="${it.precoKg===''?'':fnum(num(it.precoKg),4)}"></td>
      <td class="r" style="padding-top:12px;font-weight:600" data-l="Subtotal" data-sub>${brl(num(it.kg)*num(it.precoKg))}</td>
      <td><button type="button" class="btn sm danger" data-rm="${i}" ${itens.length<2?'disabled':''} aria-label="Remover item">×</button></td></tr>`}).join('');totals()};
    const totals=()=>{const kgT=itens.reduce((a,i)=>a+num(i.kg),0),t=bruto();const fc=freteCobrado(),d=descVal();
      $('#totLine').innerHTML=`<div><span>Peso total</span>${fkg(kgT)}</div><div><span>Média</span>${kgT?brl((t-d)/kgT)+'/kg':'—'}</div>${fc||d?`<div><span>Itens</span>${brl(t)}</div>`:''}${d?`<div><span>Desconto</span>− ${brl(d)}</div>`:''}${fc?`<div><span>Frete</span>${brl(fc)}</div>`:''}<div><span>Total</span>${brl(t-d+fc)}</div>`;
      if(!isC){const dh=$('#descHint');const pct=descPct();dh.classList.toggle('neg',d>t+0.005||pct>=100);
        dh.textContent=d>t+0.005||pct>=100?'O desconto não pode ser maior que o total dos itens.':d?(f.elements.descTipo.value==='pct'?`${fnum(pct,2)}% = ${brl(d)} de desconto.`:`${brl(d)} = ${t?fnum(d/t*100,2):'0'}% do total dos itens.`)+' O cliente paga '+brl(Math.max(0,t-d))+'.':'Abatido do total dos itens. O cliente paga o total com desconto, e o lucro e o preço médio já consideram o desconto.'}
      if(!isC)lucro();if(col==='vendas')comInfo();
      tb.querySelectorAll('tr').forEach(tr=>{const it=itens[+tr.dataset.i];tr.querySelector('[data-sub]').textContent=brl(num(it.kg)*num(it.precoKg))});credPrev();if($('#pgInfo')){pgInfo();if(f.elements.forma)fp()}};
    // frete e lucro (só na venda)
    const freteTipo=()=>isC?'nenhum':(f.elements.freteTipo.value||'nenhum');
    // CIF não é cobrado do cliente: entra só como custo interno
    const freteCobrado=()=>0;
    const bruto=()=>r2(itens.reduce((a,i)=>a+num(i.kg)*num(i.precoKg),0));
    // desconto em R$ ou em % do total dos itens
    const descPct=()=>isC||f.elements.descTipo.value!=='pct'?0:num(fv(f,'desconto'));
    const descVal=()=>isC?0:f.elements.descTipo.value==='pct'?r2(bruto()*descPct()/100):r2(num(fv(f,'desconto')));
    const totalVenda=()=>r2(bruto()-descVal()+freteCobrado());
    const lucro=()=>{const ft=freteTipo();$('#frBox').hidden=ft==='nenhum';$('#frContaL').hidden=ft!=='cif'||isO;
      $('#frHint').textContent=isO?(ft==='fob'?'FOB: o cliente paga o frete direto ao transportador. O valor aparece no orçamento.':ft==='cif'?'CIF: a 3STRUZA paga o frete. Não aparece para o cliente; entra só no cálculo do lucro.':''):ft==='cif'?'CIF: a 3STRUZA paga o frete. Não entra no total do cliente nem no romaneio; fica só interno, como custo da venda e, se escolher uma conta, saída do caixa na data da venda.':ft==='fob'?'FOB: o cliente paga o frete direto ao transportador. O valor aparece no romaneio e não entra no lucro.':'';
      const cm=custosMedios();const v={id:col==='vendas'?id:null,itens:itens.map(i=>({...i,kg:num(i.kg)})),total:totalVenda(),frete:{tipo:ft,valor:num(fv(f,'freteValor'))},impostoPct:num(fv(f,'impostoPct'))};
      const m=margemVenda(v,cm);const T=v.total,kg=itens.reduce((a,i)=>a+num(i.kg),0);const mat=bruto(),dsc=descVal();
      const alvoM=num(fv(f,'margemAlvo'));const tx=v.impostoPct/100;
      // preço por kg para chegar na margem desejada: T(1-t-a)=custo material+frete CIF
      let sug='';if(alvoM&&kg){const d=1-tx-alvoM/100;if(d>0){const Tn=(m.custoMat+m.frete)/d;const semDesc=f.elements.descTipo.value==='pct'?(descPct()<100?(Tn-freteCobrado())/(1-descPct()/100):0):Tn-freteCobrado()+dsc;const p=semDesc/kg;sug=`<div class="hint" style="margin-top:6px">Para ter <b>${fnum(alvoM,1)}%</b> de margem, venda a <b>${brl(p)}/kg</b> em média${dsc?' antes do desconto':''}${kg&&mat?` (hoje ${brl(mat/kg)}/kg)`:''}. ${itens.length===1?`<button type="button" class="btn sm" id="aplPreco" data-p="${r2(p*10000)/10000}">Usar este preço</button>`:''}</div>`}else sug='<div class="hint">Margem + impostos passam de 100%.</div>'}
      const ln=(l,v,cls='')=>`<div style="display:flex;justify-content:space-between;gap:12px;padding:3px 0" class="${cls}"><span>${l}</span><b class="num">${v}</b></div>`;
      $('#lucroBox').innerHTML=`<div style="font-size:14px;border-top:1px solid var(--line);padding-top:8px">
        ${ln('Material vendido',brl(mat))}${dsc?ln('− Desconto',brl(dsc)):''}${freteCobrado()?ln('+ Frete cobrado do cliente',brl(freteCobrado())):''}${ln('= Total da venda',brl(T))}
        ${ln('− Custo do material (custo médio)'+(m.semCusto?' *':''),brl(m.custoMat))}${m.frete?ln('− Frete CIF',brl(m.frete)):''}${m.imposto?ln(`− Impostos (${fnum(v.impostoPct,2)}%)`,brl(m.imposto)):''}
        <div style="display:flex;justify-content:space-between;gap:12px;border-top:1px solid var(--line);margin-top:4px;padding-top:6px;font-size:16px"><span><b>Lucro da venda</b></span><b class="num ${m.margem<0?'neg':'pos'}">${brl(m.margem)} <span style="font-size:13px">${T?'· '+fnum(m.margem/T*100,1)+'%':''}</span></b></div>
        ${m.semCusto?'<div class="hint">* Algum material ainda não tem custo (sem compra ou ajuste com custo/kg).</div>':''}${sug}</div>`;
      const ap=$('#aplPreco');if(ap)ap.onclick=()=>{itens[0].precoKg=+ap.dataset.p;drawRows()}};
    // comissão: kg de PP grão × centavos por kg
    const comInfo=()=>{const box=$('#comBox');if(!box)return;const kg=kgGrao(itens.map(i=>({...i,kg:num(i.kg)})));const vs=f.elements.comVend;
      box.hidden=kg<=0&&!(vs&&vs.value);if(!vs)return;const on=!!vs.value;$('#comRow2').hidden=!on;f.elements.comCent.disabled=!on;
      const cent=num(fv(f,'comCent'));$('#comHint').textContent=!on?'Escolha o vendedor para calcular a comissão.':kg<=0?'Esta venda não tem PP grão: a comissão fica zerada.':`${fkg(kg)} de PP grão × ${fnum(cent,2)} centavos = ${brl(valorComissao(kg,cent))} de comissão.`};
    const credPrev=()=>{const n=Math.max(1,parseInt(fv(f,'parcelas'))||1);const ent=num(fv(f,'entrada'));const t=totalVenda()-ent-(isC||isO?0:num(fv(f,'usoAdiant')));const v=fv(f,'primeiroVenc')||today();
      $('#credPrev').textContent=t>0?`${ent>0?'Entrada de '+brl(ent)+' no caixa + ':''}${n}x de cerca de ${brl(t/n)} · ${isC?'vai para Contas a pagar':'vai para Contas a receber'} de ${fd(v)} até ${fd(addMonths(v,n-1))}`:''};
    tb.addEventListener('input',e=>{const tr=e.target.closest('tr');if(!tr)return;const it=itens[+tr.dataset.i];const k=e.target.dataset.k;
      if(k==='qtd'||k==='pesoUn'||k==='kg'||k==='precoKg'){it[k]=e.target.value;if(k==='qtd'||k==='pesoUn'){it.kg=r2(num(it.qtd)*num(it.pesoUn));tr.querySelector('[data-k=kg]').value=fnum(it.kg)}
        if(!isC&&(k!=='precoKg')){const av=tr.querySelector('.avail');if(av)av.classList.toggle('low',dispMat(it.tipo,it.cor,id)<num(it.kg))}totals()}});
    tb.addEventListener('change',e=>{const tr=e.target.closest('tr');if(!tr)return;const it=itens[+tr.dataset.i];const k=e.target.dataset.k;
      if(k==='tipo'||k==='cor'||k==='embalagem'){it[k]=e.target.value;if(k==='embalagem'){if(it.embalagem==='granel'){it.qtd=0;it.pesoUn=0}else{it.pesoUn=embPeso(it.embalagem);it.qtd=it.qtd||1;it.kg=r2(num(it.qtd)*num(it.pesoUn))}}drawRows()}});
    tb.addEventListener('click',e=>{const b=e.target.closest('[data-rm]');if(b){itens.splice(+b.dataset.rm,1);drawRows()}});
    $('#addIt').onclick=()=>{const l=itens[itens.length-1]||{};itens.push({tipo:l.tipo||c.tipos[0],cor:c.cores[0],embalagem:l.embalagem||embPadrao().id,qtd:1,pesoUn:l.pesoUn||embPadrao().peso,kg:l.pesoUn||embPadrao().peso,precoKg:l.precoKg||''});drawRows()};
    // crédito do cliente usado na venda: abate do valor à vista (ou do que vai a prazo)
    const pid=()=>fv(f,'parceiroId');const credDisp=()=>isC||isO||pid()==='__novo'||!pid()?0:creditoCliente(pid(),id);
    const uso=()=>isC||isO||f.elements.forma.value==='permuta'?0:r2(num(fv(f,'usoAdiant')));
    const alvo=()=>{const v=f.elements.forma.value;return r2(v==='credito'?num(fv(f,'entrada')):totalVenda()-uso())};
    const adInfo=()=>{if(isC||isO)return;const d=credDisp();$('#adBox').hidden=!(d>0.005||uso()>0)||f.elements.forma.value==='permuta';
      const u=uso();$('#adHint').textContent=`Este cliente tem ${brl(d)} de crédito.${u?` Usando ${brl(u)}, ${u>d+0.005?'passa do crédito disponível.':'sobram '+brl(d-u)+'.'} ${f.elements.forma.value==='credito'?'O resto vai para entrada e parcelas.':'O cliente paga '+brl(Math.max(0,totalVenda()-u))+'.'}`:''}`};
    if(!isC){f.querySelectorAll('[name=freteTipo]').forEach(r=>r.addEventListener('change',totals));['frValor','oImp','oMargem','oDesc','oDescTipo'].forEach(k=>{$('#'+k).addEventListener('input',totals);$('#'+k).addEventListener('change',totals)})}
    const PG=pgMount(pags,alvo,isC,{prazo:()=>f.elements.forma.value!=='credito'}),pgInfo=PG.info;f.__pags=()=>pags;
    const fp=()=>{const v=f.elements.forma.value;$('#fpConta').hidden=isO||!((AVISTA.has(v)&&alvo()>0.005)||(v==='credito'&&num(fv(f,'entrada'))>0));adInfo();$('#fpCred').hidden=v!=='credito';$('#fpPerm').hidden=v!=='permuta'};
    f.querySelectorAll('[name=forma]').forEach(r=>r.addEventListener('change',()=>{fp();const v=f.elements.forma.value;if(MEIO[v]&&pags.length===1&&pags[0].meio!==v){pags[0].meio=v;const d=defaultConta(v);if(d&&!id)pags[0].contaId=d;PG.draw()}else PG.draw();pgInfo()}));
    $('#oParcelas').addEventListener('input',credPrev);$('#oEntrada').addEventListener('input',()=>{credPrev();fp();pgInfo()});$('#oVenc').addEventListener('change',credPrev);
    $('#oParc').addEventListener('change',e=>{$('#novoParc').hidden=e.target.value!=='__novo';fp();pgInfo()});
    if(!isC&&!isO){$('#oUso').addEventListener('input',()=>{fp();pgInfo();credPrev()});
      $('#usoTudo').onclick=()=>{const t=f.elements.forma.value==='credito'?totalVenda()-num(fv(f,'entrada')):totalVenda();$('#oUso').value=fnum(Math.max(0,Math.min(credDisp(),r2(t))));fp();pgInfo();credPrev()}}
    if(f.elements.comVend){f.elements.comVend.addEventListener('change',()=>{const e=byId('equipe',f.elements.comVend.value);if(e&&num(e.comissaoKg))f.elements.comCent.value=fnum(e.comissaoKg,2);comInfo()});
      f.elements.comCent.addEventListener('input',comInfo)}
    fp();drawRows();PG.draw();
  },onSubmit:async f=>{
    let parceiroId=fv(f,'parceiroId');
    if(!parceiroId)throw`Selecione o ${isC?'fornecedor':'cliente'}.`;
    const its=itens.map(i=>({tipo:i.tipo,cor:i.cor,embalagem:i.embalagem,qtd:i.embalagem==='granel'?0:num(i.qtd),pesoUn:i.embalagem==='granel'?0:num(i.pesoUn),kg:r2(num(i.kg)),precoKg:num(i.precoKg)}));
    if(its.some(i=>i.kg<=0))throw'Todo item precisa ter peso maior que zero.';
    if(its.some(i=>i.precoKg<=0)&&(isO||f.elements.forma.value!=='permuta'))throw'Informe o preço por kg de todos os itens.';
    const forma=f.elements.forma.value;
    const totalMat=r2(its.reduce((a,i)=>a+i.kg*i.precoKg,0)),totalKg=r2(its.reduce((a,i)=>a+i.kg,0));
    let frete=null,impostoPct=0,margemAlvo='';
    if(!isC){const tp=f.elements.freteTipo.value||'nenhum';const fvv=r2(num(fv(f,'freteValor')));
      if(tp!=='nenhum'&&fvv<0)throw'Valor do frete inválido.';
      frete=tp==='nenhum'?null:{tipo:tp,valor:fvv,cobrar:false,contaId:tp==='cif'&&!isO?fv(f,'freteConta'):'',transportadora:fv(f,'freteTransp'),placa:fv(f,'fretePlaca'),motorista:fv(f,'freteMotorista')};
      impostoPct=num(fv(f,'impostoPct'));if(impostoPct<0||impostoPct>=100)throw'Impostos precisam ficar entre 0 e 100%.';
      margemAlvo=fv(f,'margemAlvo')===''?'':num(fv(f,'margemAlvo'))}
    // desconto: guarda o valor em R$ (e o % quando foi digitado em %)
    let desconto=0,descontoPct='';
    if(!isC){const pct=f.elements.descTipo.value==='pct';const dv=num(fv(f,'desconto'));
      if(dv<0)throw'O desconto não pode ser negativo.';
      if(pct&&dv>=100)throw'O desconto precisa ser menor que 100%.';
      desconto=pct?r2(totalMat*dv/100):r2(dv);descontoPct=pct&&dv?dv:'';
      if(desconto>0&&desconto>=totalMat-0.005)throw`O desconto (${brl(desconto)}) precisa ser menor que o total dos itens (${brl(totalMat)}).`}
    const total=r2(totalMat-desconto);
    // comissão do vendedor (só vendas): centavos por kg de PP grão
    let comissao=null;const comT=col==='vendas'&&id?comissaoTit(id):null;
    if(col==='vendas'&&f.elements.comVend?.value){const cent=num(fv(f,'comCent'));if(cent<=0)throw'Informe a comissão em centavos por kg (ou escolha “Sem comissão”).';
      const kg=kgGrao(its);const pagarEm=fv(f,'comData');if(!pagarEm)throw'Informe quando a comissão vai ser paga.';
      comissao={equipeId:f.elements.comVend.value,centavosKg:cent,kg,valor:valorComissao(kg,cent),pagarEm,lancar:f.elements.comLancar.checked};if(!comissao.valor)comissao=null}
    if(comT?.pago&&(!comissao||comissao.equipeId!==comT.equipeId||Math.abs(comissao.valor-num(comT.valor))>0.005))throw`A comissão desta venda já foi paga em ${fd(comT.pagoEm)}. Estorne o pagamento em Contas a pagar antes de mudar o vendedor ou o valor.`;
    let novoParc=null;
    if(parceiroId==='__novo'){const nome=fv(f,'np_nome');if(!nome)throw'Informe o nome do novo cadastro.';parceiroId=nid();
      novoParc={id:parceiroId,nome,pessoa:f.elements.np_pessoa.value,documento:fv(f,'np_documento'),fornecedor:isC,cliente:!isC}}
    if(isO){if(novoParc)await put('parceiros',novoParc);
      else{const p=byId('parceiros',parceiroId);if(p&&!p.cliente)await put('parceiros',{...p,cliente:true})}
      const rec={...o,id:id||nid(),numero:id?o.numero:await proximoNumero(col),data:fv(f,'data')||today(),parceiroId,itens:its,total,totalKg,totalMat,desconto,descontoPct,frete,impostoPct,margemAlvo,
        validade:fv(f,'validade'),condicao:fv(f,'condicao'),obs:fv(f,'obs'),criadoEm:o.criadoEm||Date.now()};
      await put(col,rec);toast(`${rotOp(col,rec)} salvo`);return}
    // venda acima do estoque: avisa e pede um segundo clique para confirmar
    if(!isC){const falta=faltaEstoque(its,id);const sig=JSON.stringify(its.map(i=>[i.tipo,i.cor,i.kg]));
      if(falta.length&&f.dataset.semEstoque!==sig){f.dataset.semEstoque=sig;const btn=f.querySelector('[type=submit]');if(btn)btn.textContent='Vender mesmo assim';
        throw 'Estoque insuficiente: '+falta.map(x=>`${x.tipo} ${x.cor} tem ${fkg(x.tem)} e a venda pede ${fkg(x.pede)}`).join('; ')+'. Confira o material ou clique em “Vender mesmo assim”.'}}
    const opId=id||nid();const data=fv(f,'data')||today();
    const parcelas=forma==='credito'?Math.max(1,Math.min(60,parseInt(fv(f,'parcelas'))||1)):0;
    const primeiroVenc=forma==='credito'?(fv(f,'primeiroVenc')||today()):'';
    // a prazo pode ter entrada à vista; o resto vira parcelas
    const entrada=forma==='credito'?r2(num(fv(f,'entrada'))):0;
    let prazoMeio=forma==='credito'?(f.elements.prazoMeio.value||''):'';
    if(forma==='credito'&&!prazoMeio&&!(id&&o.forma==='credito'))throw'Escolha como as parcelas serão pagas: PIX a prazo ou Promissória.';
    // crédito do cliente (adiantamento) usado como abatimento
    const usoAdiant=isC||forma==='permuta'?0:r2(num(fv(f,'usoAdiant')));
    if(usoAdiant<0)throw'Valor do crédito usado inválido.';
    if(usoAdiant>0){const disp=parceiroId==='__novo'?0:creditoCliente(parceiroId,id);
      if(usoAdiant>disp+0.005)throw`O cliente só tem ${brl(disp)} de crédito de adiantamento.`;
      if(usoAdiant>total-entrada+0.005)throw`O crédito usado (${brl(usoAdiant)}) passa do valor da venda${entrada?' menos a entrada':''} (${brl(total-entrada)}).`}
    if(entrada<0||(forma==='credito'&&entrada>=total-usoAdiant-0.005&&total>0))throw'A entrada precisa ser menor que o total. Se foi tudo à vista, escolha Dinheiro ou PIX.';
    const valorCaixa=AVISTA.has(forma)?r2(total-usoAdiant):entrada;
    const usaConta=(AVISTA.has(forma)&&valorCaixa>0.005)||entrada>0;
    const pagamentos=usaConta?pgCollect(f.__pags(),valorCaixa,forma==='credito'?'à entrada':'ao total'):[];
    // linhas a prazo (PIX a prazo / Promissória) não entram no caixa: viram contas a receber/pagar
    const prazoPgs=pagamentos.filter(p=>MEIO_PRAZO[p.meio]),caixaPgs=pagamentos.filter(p=>!MEIO_PRAZO[p.meio]);
    if(forma==='credito'&&prazoPgs.length)throw'A entrada é o que foi pago à vista. As parcelas a prazo saem de “Parcelas” e “1º vencimento”.';
    const contaId=caixaPgs[0]?.contaId||'';
    // à vista com formas diferentes fica como "Vários"
    const formaRec=AVISTA.has(forma)?(!pagamentos.length?'adiantamento':new Set(pagamentos.map(p=>p.meio)).size===1?pagamentos[0].meio:'misto'):forma;
    const aPrazo=forma==='credito'?r2(total-entrada-usoAdiant):0;
    if(forma!=='credito'){const tipos=new Set(prazoPgs.map(p=>PRAZO_DE[p.meio]));prazoMeio=tipos.size===1?[...tipos][0]:''}
    const lado=isC?'pagar':'receber',categoria=isC?'Compra de material':'Venda de material';
    // edição: decide o que fazer com as parcelas já existentes, sem perder baixas
    let plano='novo';const lk=id?linked(id):{tit:[],mov:[]};const pagos=lk.tit.filter(t=>t.pago);
    if(id&&pagos.length){
      if((o.forma==='credito')!==(forma==='credito'))throw`Esta ${isC?'compra':'venda'} tem parcelas já ${isC?'pagas':'recebidas'}. Estorne-as em Contas a ${lado} antes de mudar a forma de pagamento.`;
      const pagoSoma=r2(pagos.reduce((a,t)=>a+num(t.valor),0));
      if(forma!=='credito')plano='linhas';
      else if(r2(num(o.total)-num(o.entrada)-num(o.usoAdiant))===aPrazo&&num(o.parcelas)===parcelas&&o.primeiroVenc===primeiroVenc)plano='manter';
      else{if(aPrazo<pagoSoma-0.005)throw`Já foram ${isC?'pagos':'recebidos'} ${brl(pagoSoma)} em parcelas, mais que o novo valor a prazo de ${brl(aPrazo)}. Estorne alguma parcela antes.`;
        if(aPrazo-pagoSoma>0.005&&parcelas<=pagos.length)throw`${pagos.length} parcela(s) já ${isC?'paga(s)':'recebida(s)'}. Use mais de ${pagos.length} parcelas para o valor que falta.`;
        plano='refazerAbertas'}}
    if(novoParc)await put('parceiros',novoParc);
    else{const p=byId('parceiros',parceiroId);if(p&&!(isC?p.fornecedor:p.cliente))await put('parceiros',{...p,[isC?'fornecedor':'cliente']:true})}
    const numero=id?o.numero:await proximoNumero(col);
    // venda: sequência do dia; muda só se a data mudar
    const seq=isC?undefined:(id&&o.data===data?seqDia(o):proximoSeqDia(data,opId));
    const rec={...o,id:opId,numero,...(isC?{}:{seqDia:seq}),data,parceiroId,itens:its,total,totalKg,forma:formaRec,contaId,pagamentos,entrada,parcelas,prazoMeio,...(isC?{}:{totalMat,desconto,descontoPct,frete,impostoPct,margemAlvo,usoAdiant,comissao,...(orc?{orcamentoId:orc.id}:{})}),primeiroVenc,permutaDesc:forma==='permuta'?fv(f,'permutaDesc'):'',obs:fv(f,'obs'),criadoEm:o.criadoEm||Date.now()};
    await put(col,rec);
    const pn=parcNome(parceiroId)!=='—'?parcNome(parceiroId):(novoParc?.nome||'');
    const desc=`${rotOp(col,rec)} · ${pn}`;
    const novasParcelas=(n,valor,venc,ini,tot,grupo)=>genTitulos({lado,descricao:desc,parceiroId,prazoMeio,categoria,natureza:isC?'variavel':'',ref:{col,id:opId},criadoEm:Date.now()},'parcelada',n,valor,venc).map((x,i)=>({...x,parcela:ini+i,totalParcelas:tot,grupo:grupo||x.grupo}));
    // parcelas
    // parcelas que vêm das linhas a prazo de uma venda/compra à vista
    const deLinhas=()=>{const n=prazoPgs.length,grupo=lk.tit[0]?.grupo||nid();return prazoPgs.map((p,i)=>({lado,descricao:desc,parceiroId,categoria,natureza:isC?'variavel':'',ref:{col,id:opId},criadoEm:Date.now(),
      id:nid(),modo:'parcelada',grupo,parcela:i+1,totalParcelas:n,vencimento:p.venc,valor:p.valor,pago:false,prazoMeio:PRAZO_DE[p.meio]}))};
    if(plano==='linhas'){const novas=deLinhas();const livres=pagos.slice();
      for(const x of novas){const k=livres.findIndex(t=>Math.abs(num(t.valor)-x.valor)<0.005&&t.vencimento===x.vencimento);if(k>=0){x.id=livres[k].id;x.pago=true;x.manter=livres.splice(k,1)[0]}}
      if(livres.length)throw`Há parcela já ${isC?'paga':'recebida'} (${livres.map(t=>brl(t.valor)+' de '+fd(t.vencimento)).join(', ')}) que não está mais nas linhas a prazo. Estorne-a em Contas a ${lado} antes.`;
      for(const t of lk.tit.filter(t=>!t.pago))await del('titulos',t.id);
      for(const x of novas){if(x.manter){const {manter,...r}=x;await put('titulos',{...manter,descricao:desc,parceiroId,parcela:r.parcela,totalParcelas:r.totalParcelas,prazoMeio:r.prazoMeio})}else{delete x.manter;await put('titulos',x)}}}
    else if(plano==='manter'){for(const t of lk.tit)if(t.descricao!==desc||t.parceiroId!==parceiroId||(!t.pago&&(t.prazoMeio||'')!==prazoMeio))await put('titulos',{...t,descricao:desc,parceiroId,...(t.pago?{}:{prazoMeio})})}
    else if(plano==='refazerAbertas'){
      for(const t of lk.tit.filter(t=>!t.pago))await del('titulos',t.id);
      const ord=pagos.slice().sort((a,b)=>a.vencimento.localeCompare(b.vencimento));
      for(const [i,t] of ord.entries())await put('titulos',{...t,parcela:i+1,totalParcelas:parcelas,descricao:desc,parceiroId});
      const resta=r2(aPrazo-ord.reduce((a,t)=>a+num(t.valor),0));
      if(resta>0.005)for(const x of novasParcelas(parcelas-ord.length,resta,addMonths(primeiroVenc,ord.length),ord.length+1,parcelas,ord[0]?.grupo))await put('titulos',x)}
    else{for(const t of lk.tit)await del('titulos',t.id);
      if(forma==='credito'&&aPrazo>0)for(const x of novasParcelas(parcelas,aPrazo,primeiroVenc,1,parcelas))await put('titulos',x);
      else if(prazoPgs.length)for(const x of deLinhas())await put('titulos',x)}
    // lançamento de caixa da própria operação (à vista ou entrada): atualiza no lugar
    const proprios=S.movimentos.filter(m=>m.ref?.col===col&&m.ref.id===opId&&!m.ref.frete);
    // frete CIF pago por nós: uma saída no caixa ligada à venda
    if(!isC){const fm=S.movimentos.filter(m=>m.ref?.col===col&&m.ref.id===opId&&m.ref.frete);
      if(frete?.tipo==='cif'&&frete.valor>0&&frete.contaId){await put('movimentos',{...(fm[0]||{id:nid(),criadoEm:Date.now()}),tipo:'saida',data,valor:frete.valor,contaId:frete.contaId,descricao:`Frete CIF · ${rotOp(col,rec)} · ${pn}${frete.transportadora?' · '+frete.transportadora:''}`,categoria:'Frete de venda',parceiroId,ref:{col,id:opId,frete:true}});for(const m of fm.slice(1))await del('movimentos',m.id)}
      else for(const m of fm)await del('movimentos',m.id)}
    // um lançamento por conta; reaproveita os existentes na edição
    const {pares,sobra}=parear(caixaPgs,proprios);
    for(const [i,pg] of caixaPgs.entries()){const m0=pares[i];
      await put('movimentos',comCheque({...(m0||{id:nid(),criadoEm:Date.now()}),tipo:isC?'saida':'entrada',data,valor:pg.valor,contaId:pg.contaId,descricao:desc+` (${forma==='credito'?'entrada · ':''}${pgTxt(pg,isC)})`+(caixaPgs.length>1?` ${i+1}/${caixaPgs.length}`:''),meio:pg.meio,cheque:pg.cheque||null,categoria,parceiroId,ref:{col,id:opId}},m0))}
    for(const m of sobra)await del('movimentos',m.id);
    if(col==='vendas')await syncComissao(rec,pn);
    // orçamento que virou venda fica marcado como vendido
    if(orc)await put('orcamentos',{...orc,vendaId:opId});
    toast(`${rotOp(col,rec)} salva`);
  }});
}
// conta a pagar da comissão: criada ao fechar a venda (se pedir), atualizada na edição; paga continua como está
async function syncComissao(v,pn=parcNome(v.parceiroId)){const c=v.comissao,t=comissaoTit(v.id);
  if(!c){if(t&&!t.pago)await removeComissao(v.id);return}
  if(!t&&!c.lancar)return;
  if(t&&!t.pago&&!c.lancar){await removeComissao(v.id);return}
  const desc=`Comissão ${equipeNome(c.equipeId)} · ${rotOp('vendas',v)} · ${pn} · ${fkg(c.kg)} de grão`;
  if(t?.pago){if(t.descricao!==desc)await put('titulos',{...t,descricao:desc});return}
  await put('titulos',{...(t||{id:nid(),grupo:nid(),criadoEm:Date.now()}),lado:'pagar',modo:'unica',parcela:1,totalParcelas:1,descricao:desc,equipeId:c.equipeId,parceiroId:'',categoria:'Comissões',natureza:'variavel',vencimento:c.pagarEm,valor:c.valor,pago:false,ref:{col:'vendas',id:v.id,comissao:true}})}
// "Pagar comissão" na lista de vendas: lança em contas a pagar (se ainda não está) e abre o pagamento
async function pagarComissao(vendaId){const v=byId('vendas',vendaId);if(!v?.comissao)return;
  if(!comissaoTit(vendaId))await syncComissao({...v,comissao:{...v.comissao,lancar:true}});
  if(!v.comissao.lancar)await put('vendas',{...v,comissao:{...v.comissao,lancar:true}});
  const t=comissaoTit(vendaId);if(t&&!t.pago)formBaixa(t.id)}
async function delOp(col,id){
  const o=byId(col,id);
  if(col==='orcamentos'){if(await ask('Excluir orçamento',`Excluir o orçamento nº ${o.numero} de ${fd(o.data)} (${brl(o.total)})? Não mexe no estoque nem no caixa${o.vendaId&&byId('vendas',o.vendaId)?'; a venda feita a partir dele continua':''}.`,[{label:'Excluir',cls:'danger',v:true}])){await del(col,id);toast('Excluído')}return}
  const{tit,mov}=linked(id);
  const ok=await ask(`Excluir ${rotOp(col,o).toLowerCase()}`,`Excluir a ${col==='compras'?'compra':'venda'} de ${fd(o.data)} (${brl(o.total)})? O estoque será recalculado${mov.length?`, ${mov.length} lançamento(s) de caixa`:''}${tit.length?`${mov.length?' e':','} ${tit.length} parcela(s)`:''} também serão removidos${comissaoTit(id)?`, junto com a comissão do vendedor${comissaoTit(id).pago?' (já paga: o pagamento sai do caixa)':''}`:''}.`,[{label:'Excluir',cls:'danger',v:true}]);
  if(!ok)return;await removeLinked(id);if(col==='vendas')await removeComissao(id);await del(col,id);toast('Excluído');
}

export {formOp,delOp,syncComissao,pagarComissao};
