import {comCheque,chequeTxt} from '../cheques.js';
import {S,byId,del,parcNome,put} from '../dados.js';
import {pgBox,pgCollect,pgInit,pgMount,pgTxt} from './pagamento.js';
import {ask,contaOpts,defaultConta,fv,modal,toast} from '../modal.js';
import {MEIO,MEIO_PRAZO,PRAZO_DE,creditoCliente,linked,proximoNumero} from '../regras.js';
import {$,addDays,brl,esc,fd,fnum,nid,num,r2,today} from '../util.js';

/* ===================== troca de cheques devolvidos =====================
   Um ou mais cheques recebidos voltaram (sem fundo, devolvidos pelo banco) e o cliente pagou com outros
   cheques, com datas e valores diferentes, e se precisar com PIX, dinheiro, cartão, PIX a prazo ou promissória.
   - Os cheques que voltaram ficam com devolvido:{em,trocaId}: saem de "a compensar", do saldo e de Contas a receber,
     mas continuam no histórico (filtro "Devolvidos" em Cheques). Um cheque já compensado volta a ficar fora do saldo.
   - A troca (coleção trocas) guarda os pagamentos novos. Cheques novos ficam a compensar; PIX, dinheiro e cartão entram
     no caixa; PIX a prazo e promissória viram contas a receber. Tudo com ref {col:'trocas',id}.
   - Se o novo valor for menor, falta: o operador completa com outras formas ou com o crédito de adiantamento do cliente (usoCredito).
   - Se for maior, sobra: vira adiantamento do cliente (crédito para a próxima compra, mesmo com cheques para frente)
     ou é devolvido na hora (troco, saída do caixa). Assim as vendas antigas ficam quitadas. */

const devolvido=m=>!!m.devolvido;
// cheques recebidos do cliente que podem ter voltado: a compensar ou já compensados, ainda não trocados
const chequesDoCliente=pid=>S.movimentos.filter(m=>m.meio==='cheque'&&m.tipo!=='saida'&&!m.devolvido&&(m.pendente||m.compensadoEm)&&(pid?m.parceiroId===pid:true)&&!m.cheque?.semDados)
  .sort((a,b)=>(a.venceEm||a.cheque?.bomPara||a.data).localeCompare(b.venceEm||b.cheque?.bomPara||b.data));

function formTroca(movId){const m0=byId('movimentos',movId);if(!m0||m0.meio!=='cheque'||m0.tipo==='saida'||m0.devolvido)return;
  const pid=m0.parceiroId||'';const lista=chequesDoCliente(pid);if(!lista.some(m=>m.id===m0.id))lista.unshift(m0);
  const cred=pid?Math.max(0,creditoCliente(pid)):0;
  const c0=m0.cheque||{};
  const pags=pgInit({pagamentos:[{meio:'cheque',contaId:m0.contaOrig||m0.contaId,valor:'',cheque:{titular:c0.titular||'proprio',nome:c0.titular==='terceiro'?c0.nome:''}}]});
  const linhaChq=m=>`<label style="display:flex;gap:10px;align-items:flex-start;font-weight:500;padding:6px 0;border-top:1px dashed var(--line)">
      <input type="checkbox" name="dev" value="${m.id}" ${m.id===m0.id?'checked':''} style="width:auto;margin-top:3px">
      <span style="flex:1"><b>${brl(m.valor)}</b> · ${esc(chequeTxt(m))} · bom para ${fd(m.cheque?.bomPara||m.venceEm||m.data)}
        <span class="muted" style="display:block;font-size:12.5px">${esc(m.descricao||'')}${m.compensadoEm?` · <b>já marcado como compensado em ${fd(m.compensadoEm)}</b>: sai do saldo do caixa`:''}${(m.prazos||[]).length?` · reprogramado ${m.prazos.length}×`:''}</span></span></label>`;
  modal('Cheque voltou: trocar por outros',`
    <p class="hint" style="margin:0">Marque os cheques que voltaram e informe como o cliente pagou no lugar deles. Os novos podem ter outros valores e datas. Se der menos, você diz como o cliente completou; se der mais, você diz o que fazer com a sobra. As vendas antigas ficam quitadas.</p>
    <div class="box"><div class="hint" style="font-weight:600">Cheques que voltaram${pid?' · '+esc(parcNome(pid)):''}</div>${lista.map(linhaChq).join('')}
      <div style="border-top:1px solid var(--line);padding-top:8px">Total que voltou: <b id="trDev"></b></div></div>
    <div class="row"><label class="fl">Data da troca<input type="date" name="data" value="${today()}"></label>
      <label class="fl">Motivo<select name="motivo"><option>Devolvido pelo banco</option><option>Sem fundo</option><option>Devolvido duas vezes</option><option>Cliente pediu para trocar</option><option>Outro</option></select></label></div>
    <div class="box">${pgBox('Como o cliente pagou no lugar (cheques novos e outras formas)')}</div>
    ${cred>0.005?`<div class="box"><label class="fl" style="flex-direction:row;align-items:center;gap:8px;font-weight:500"><input type="checkbox" name="usaCred" id="trUsaCred" style="width:auto"> Usar o crédito de adiantamento do cliente (tem ${brl(cred)})</label>
      <label class="fl" id="trCredBox" hidden style="max-width:220px">Valor do crédito usado (R$)<input name="usoCredito" id="trUso" inputmode="decimal" placeholder="0,00"></label></div>`:''}
    <div class="box" id="trDif"></div>
    <div class="box" id="trSobra" hidden><div class="hint" style="font-weight:600" id="trSobraTit"></div>
      <div class="opts" style="flex-direction:column;align-items:flex-start">
        <label><input type="radio" name="destino" value="adiantamento" checked> Deixar como adiantamento: crédito do cliente para a próxima compra</label>
        <label><input type="radio" name="destino" value="troco"> Devolver agora ao cliente (troco)</label></div>
      <div class="row" id="trTroco" hidden><label class="fl">Devolvido em<select name="trocoMeio">${['dinheiro','pix'].map(k=>`<option value="${k}">${MEIO[k]}</option>`).join('')}</select></label>
        <label class="fl">Sai de qual caixa<select name="trocoConta">${contaOpts(defaultConta('dinheiro'))}</select></label></div>
      <p class="hint" style="margin:0">Mesmo que os cheques novos sejam para frente, a sobra já fica registrada agora.</p></div>
    <label class="fl">Observações<textarea name="obs" placeholder="Opcional"></textarea></label>`,
  {wide:true,submit:'Salvar troca',onMount:f=>{
    const devSel=()=>[...f.querySelectorAll('[name=dev]:checked')].map(x=>byId('movimentos',x.value)).filter(Boolean);
    const totDev=()=>r2(devSel().reduce((a,m)=>a+num(m.valor),0));
    const uso=()=>f.elements.usaCred?.checked?r2(num(fv(f,'usoCredito'))):0;
    const alvo=()=>r2(totDev()-uso());
    const PG=pgMount(pags,alvo,false,{prazo:()=>true});
    const upd=()=>{if(!$('#trDev'))return;$('#trDev').textContent=brl(totDev());PG.info();
      const novo=valorNovo(pags,alvo());const dif=r2(novo-alvo());
      const quick=[['pix','PIX'],['dinheiro','Dinheiro'],['cartao','Cartão'],['cheque','Mais um cheque'],['pixprazo','PIX a prazo'],['promissoria','Promissória']];
      $('#trDif').innerHTML=!devSel().length?'<b>Marque pelo menos um cheque que voltou.</b>'
        :dif<-0.005?`<div><b class="neg">Faltam ${brl(-dif)}</b> para cobrir os cheques que voltaram (${brl(totDev())}${uso()?` − crédito ${brl(uso())}`:''}, novos ${brl(novo)}).</div>
          <div class="hint" style="font-weight:600;margin:6px 0">Como o cliente quitou o restante?</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">${quick.map(([k,l])=>`<button type="button" class="btn sm" data-trq="${k}">+ ${l}</button>`).join('')}</div>
          <p class="hint" style="margin:6px 0 0">PIX a prazo e promissória vão para Contas a receber com o vencimento que você informar.${cred>0.005?' Também dá para usar o crédito de adiantamento acima.':''}</p>`
        :dif>0.005?`<b class="pos">O cliente pagou ${brl(dif)} a mais</b> (voltou ${brl(totDev())}${uso()?` − crédito ${brl(uso())}`:''}, novos ${brl(novo)}).`
        :`<b class="pos">Valores conferem</b>: os novos pagamentos cobrem os ${brl(totDev())} que voltaram.`;
      $('#trSobra').hidden=!(dif>0.005&&devSel().length);$('#trSobraTit').textContent=`O que fazer com os ${brl(Math.max(0,dif))} a mais?`;
      $('#trTroco').hidden=f.elements.destino.value!=='troco';
      if(f.elements.usaCred)$('#trCredBox').hidden=!f.elements.usaCred.checked};
    f.addEventListener('input',upd);f.addEventListener('change',()=>setTimeout(upd));
    f.addEventListener('click',e=>{if(e.target.closest('[data-pgrm]'))setTimeout(upd)});
    // linha nova: cheque do mesmo titular do que voltou (ex.: cheque de terceiro)
    const add0=$('#addPg').onclick;$('#addPg').onclick=()=>{add0();pags[pags.length-1].cheque={titular:c0.titular||'proprio',nome:c0.titular==='terceiro'?c0.nome:''};PG.draw();upd()};
    $('#trDif').addEventListener('click',e=>{const b=e.target.closest('[data-trq]');if(!b)return;const meio=b.dataset.trq;
      // só aparece quando falta, e aí não há linha vazia: a linha nova fica com o restante
      pags.push({meio,contaId:MEIO_PRAZO[meio]?'':defaultConta(meio),valor:'',venc:MEIO_PRAZO[meio]?addDays(today(),30):'',cheque:{titular:c0.titular||'proprio',nome:c0.titular==='terceiro'?c0.nome:''}});PG.draw();upd()});
    f.elements.usaCred?.addEventListener('change',()=>{if(f.elements.usaCred.checked&&!fv(f,'usoCredito'))$('#trUso').value=fnum(Math.min(cred,totDev()));upd()});
    PG.draw();upd();
  },onSubmit:async f=>{
    const devs=[...f.querySelectorAll('[name=dev]:checked')].map(x=>byId('movimentos',x.value)).filter(Boolean);
    if(!devs.length)throw'Marque pelo menos um cheque que voltou.';
    const valorDevolvido=r2(devs.reduce((a,m)=>a+num(m.valor),0));
    const usoCredito=f.elements.usaCred?.checked?r2(num(fv(f,'usoCredito'))):0;
    if(usoCredito<0)throw'Valor do crédito inválido.';
    if(usoCredito>cred+0.005)throw`O cliente só tem ${brl(cred)} de crédito de adiantamento.`;
    if(usoCredito>valorDevolvido+0.005)throw'O crédito usado passa do valor dos cheques que voltaram.';
    const alvo=r2(valorDevolvido-usoCredito);
    const vazios=pags.filter(x=>x.valor==='').length;
    const pagamentos=alvo<=0.005&&pags.length===1&&pags[0].valor===''?[]:pgCollect(pags,vazios===1?alvo:r2(pags.reduce((a,x)=>a+num(x.valor),0)),'');
    const valorNovoT=r2(pagamentos.reduce((a,p)=>a+p.valor,0));
    const dif=r2(valorNovoT-alvo);
    if(dif<-0.005)throw`Faltam ${brl(-dif)}. Diga como o cliente quitou o restante: use os botões “+ PIX”, “+ Dinheiro”, “+ PIX a prazo”, “+ Promissória” ou o crédito de adiantamento.`;
    const sobra=dif>0.005?dif:0;
    const destino=sobra?f.elements.destino.value:'';
    const trocoConta=destino==='troco'?fv(f,'trocoConta'):'';const trocoMeio=destino==='troco'?fv(f,'trocoMeio'):'';
    if(destino==='troco'&&!trocoConta)throw'Escolha de qual caixa sai o troco.';
    const data=fv(f,'data')||today();const motivo=fv(f,'motivo');
    const id=nid();const numero=await proximoNumero('trocas');
    const pn=parcNome(pid);const desc=`Troca de cheque devolvido nº ${numero}${pid?' · '+pn:''}`;
    const categoria='Troca de cheque devolvido';
    let adiantId='';
    if(destino==='adiantamento'){adiantId=nid();
      await put('adiantamentos',{id:adiantId,numero:await proximoNumero('adiantamentos'),tipo:'entrada',data,parceiroId:pid,valor:sobra,forma:'troca',contaId:'',pagamentos:[],vendaId:'',trocaId:id,
        obs:`Valor a mais na troca de cheques devolvidos nº ${numero}`,criadoEm:Date.now()})}
    await put('trocas',{id,numero,data,parceiroId:pid,motivo,devolvidos:devs.map(m=>m.id),valorDevolvido,usoCredito,pagamentos,valorNovo:valorNovoT,sobra,destino,adiantId,
      troco:destino==='troco'?{contaId:trocoConta,meio:trocoMeio}:null,obs:fv(f,'obs'),criadoEm:Date.now()});
    // os cheques que voltaram: saem de "a compensar" e do saldo, mas ficam no histórico
    for(const m of devs){let x=m;
      if(m.compensadoEm){const {compensadoEm,dataOrig,contaOrig,...r}=m;x={...r,data:dataOrig||m.data,contaId:contaOrig||m.contaId,compensadoAntes:{em:compensadoEm,data:m.data,contaId:m.contaId}}}
      await put('movimentos',{...x,pendente:true,devolvido:{em:data,trocaId:id,motivo}})}
    const caixa=pagamentos.filter(p=>!MEIO_PRAZO[p.meio]),prazo=pagamentos.filter(p=>MEIO_PRAZO[p.meio]);
    for(const [i,pg] of caixa.entries())await put('movimentos',comCheque({id:nid(),criadoEm:Date.now(),tipo:'entrada',data,valor:pg.valor,contaId:pg.contaId,
      descricao:desc+` (${pgTxt(pg,false)})`+(caixa.length>1?` ${i+1}/${caixa.length}`:''),meio:pg.meio,cheque:pg.cheque||null,categoria,parceiroId:pid,ref:{col:'trocas',id}}));
    const grupo=nid();
    for(const [i,p] of prazo.entries())await put('titulos',{id:nid(),lado:'receber',descricao:desc,parceiroId:pid,categoria,natureza:'',ref:{col:'trocas',id},criadoEm:Date.now(),
      modo:'parcelada',grupo,parcela:i+1,totalParcelas:prazo.length,vencimento:p.venc,valor:p.valor,pago:false,prazoMeio:PRAZO_DE[p.meio]});
    if(destino==='troco')await put('movimentos',{id:nid(),criadoEm:Date.now(),tipo:'saida',data,valor:sobra,contaId:trocoConta,meio:trocoMeio,
      descricao:desc+' (troco devolvido ao cliente)',categoria,parceiroId:pid,ref:{col:'trocas',id}});
    toast(`Troca salva · ${devs.length} cheque(s) devolvido(s) de ${brl(valorDevolvido)}`+(sobra?` · ${brl(sobra)} ${destino==='troco'?'devolvido':'como adiantamento'}`:''));
  }});
}
// soma das linhas; uma linha vazia fica com o que falta para o alvo
function valorNovo(pags,alvo){const soma=pags.reduce((a,x)=>a+num(x.valor),0);const vazios=pags.filter(x=>x.valor==='').length;
  return r2(vazios===1?Math.max(soma,alvo):soma)}

// desfaz a troca: os cheques voltam para a compensar (ou compensados) e somem os pagamentos novos
async function desfazerTroca(trocaId){const t=byId('trocas',trocaId);if(!t)return;
  const {tit,mov}=linked(trocaId);
  if(mov.some(m=>m.compensadoEm))return void await ask('Não dá para desfazer',`Um cheque novo desta troca já foi marcado como compensado. Desfaça a compensação em Cheques antes.`,[]);
  if(tit.some(x=>x.pago))return void await ask('Não dá para desfazer',`Uma parcela a prazo desta troca já foi recebida. Estorne-a em Contas a receber antes.`,[]);
  const ad=t.adiantId&&byId('adiantamentos',t.adiantId);
  if(ad&&creditoCliente(t.parceiroId)-num(ad.valor)<-0.005)return void await ask('Não dá para desfazer',`O valor a mais desta troca (${brl(ad.valor)}) já foi usado como crédito em venda. Tire o abatimento da venda antes.`,[]);
  if(!await ask('Desfazer troca nº '+t.numero,`Os ${t.devolvidos.length} cheque(s) que voltaram (${brl(t.valorDevolvido)}) voltam para a situação anterior e os pagamentos novos desta troca são apagados.`,[{label:'Desfazer troca',cls:'danger',v:true}]))return;
  for(const m of mov)await del('movimentos',m.id);for(const x of tit)await del('titulos',x.id);
  if(ad)await del('adiantamentos',ad.id);
  for(const mid of t.devolvidos){const m=byId('movimentos',mid);if(!m)continue;const {devolvido,compensadoAntes,...r}=m;
    if(compensadoAntes){const {pendente,...y}=r;await put('movimentos',{...y,compensadoEm:compensadoAntes.em,data:compensadoAntes.data,contaId:compensadoAntes.contaId,dataOrig:m.data,contaOrig:m.contaId})}
    else await put('movimentos',r)}
  await del('trocas',trocaId);toast('Troca desfeita');
}

export {devolvido,chequesDoCliente,formTroca,desfazerTroca,valorNovo};
