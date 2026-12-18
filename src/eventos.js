import {baixarBackup,baixarBackupJSON} from './backup.js';
import {COLS,S,byId,cfg,del,put} from './dados.js';
import {UI,go} from './estado.js';
import {formAjuste} from './forms/ajuste.js';
import {formConta} from './forms/conta.js';
import {formMov} from './forms/movimento.js';
import {delOp,formOp,pagarComissao} from './forms/operacao.js';
import {delEquipe,formEquipe,lancarSalario,pagarEquipe} from './forms/equipe.js';
import {delAdiant,formAdiant} from './forms/adiantamento.js';
import {desfazerTroca,formTroca} from './forms/troca.js';
import {formParc,verParc} from './forms/parceiro.js';
import {delTitulo,estornar,formBaixa,formTitulo} from './forms/titulo.js';
import {extratoCaixa,orcamento,promissorias,recibo,reciboAdiant,romaneio} from './impressos.js';
import {ask,fv,modal,modalClose,toast} from './modal.js';
import {render} from './render.js';
import {desfazerCompensacao,formCompensar,formDadosCheque,formReprogramar} from './cheques.js';
import {baixarCSV} from './telas/caixa.js';
import {saveCfg} from './telas/configuracoes.js';
import {HIST,descReg,loadHist,verHist} from './telas/historico.js';
import {csvRel,csvTit} from './telas/relatorios.js';
import {SEP,chaveMat} from './telas/estoque.js';
import {NOMEOP,embNome,embalagens,rotOp} from './regras.js';
// salva a lista de embalagens e mantém pesoSaco/pesoBag (usados por versões antigas) iguais
const cfgEmbPatch=l=>{const p={embalagens:l};const s=l.find(e=>e.id==='saco'),b=l.find(e=>e.id==='bigbag');if(s)p.pesoSaco=num(s.peso)||25;if(b)p.pesoBag=num(b.peso)||1000;return p};
import {addMonths,brl,esc,nid,num} from './util.js';

/* ===================== eventos ===================== */
document.addEventListener('click',async e=>{
  const g=e.target.closest('[data-go]');if(g){e.preventDefault();if(modalClose)modalClose();if(g.dataset.go==='cadastros'&&g.dataset.v)UI.cadFiltro=g.dataset.v;go(g.dataset.go);return}
  const b=e.target.closest('[data-act]');if(!b||b.tagName==='SELECT')return;
  const a=b.dataset.act,id=b.dataset.id;
  try{switch(a){
    case 'mes':UI.mes=addMonths(UI.mes+'-01',+b.dataset.d).slice(0,7);render();break;
    case 'novaConta':formConta();break;case 'editConta':formConta(id);break;
    case 'mov':formMov(b.dataset.t);break;case 'transf':formMov('transferencia');break;
    case 'editMov':formMov(null,id);break;
    case 'delMov':{const m=byId('movimentos',id);
      if(m.ref){const src=m.ref.col==='titulos'?byId('titulos',m.ref.id):byId(m.ref.col,m.ref.id);
        if(m.ref.col==='titulos'&&src){await estornar(src.id);break}
        if(src){await ask('Lançamento vinculado',`Este lançamento veio da ${rotOp(m.ref.col,src).toLowerCase()}. Para removê-lo, edite ou exclua ${NOMEOP[m.ref.col]||'a origem'}.`,[]);break}}
      if(await ask('Excluir movimentação',`Excluir <b>${esc(m.descricao)}</b> de ${brl(m.valor)}?`,[{label:'Excluir',cls:'danger',v:true}])){await del('movimentos',id);toast('Excluído')}break}
    case 'filtroConta':UI.filtroConta=UI.filtroConta===id?'':id;render();break;
    case 'per':UI.per=b.dataset.v;render();break;
    case 'csv':baixarCSV();break;case 'extratoImp':extratoCaixa();break;
    case 'csvTit':csvTit(b.dataset.lado);break;case 'csvRel':csvRel(b.dataset.k);break;case 'recibo':recibo(b.dataset.col,id);break;case 'romaneio':romaneio(id);break;
    case 'npOp':{const da=S.titulos.filter(t=>t.ref?.col===b.dataset.col&&t.ref.id===id&&t.prazoMeio==='promissoria');const ab=da.filter(t=>!t.pago);promissorias((ab.length?ab:da).map(t=>t.id));break}
    case 'npTit':promissorias([id]);break;
    case 'backup':baixarBackup();break;case 'backupJson':baixarBackupJSON();break;
    case 'limparBusca':UI.busca='';render();break;
    case 'caixaMais':UI.caixaLim=(UI.caixaLim||200)+500;render();break;
    case 'filtroT':UI.filtroT=b.dataset.v;render();break;
    case 'chqFiltro':UI.chqFiltro=b.dataset.v;render();break;
    case 'chqOk':formCompensar(id);break;case 'chqDados':formDadosCheque(id);break;case 'chqPrazo':formReprogramar(id);break;
    case 'chqVoltou':formTroca(id);break;case 'trocaDesfazer':await desfazerTroca(id);break;
    case 'chqDesfazer':if(await ask('Desfazer compensação','O cheque volta para a lista de a compensar e o valor sai do saldo do caixa.',[{label:'Desfazer',cls:'danger',v:true}]))await desfazerCompensacao(id);break;
    case 'cadFiltro':UI.cadFiltro=b.dataset.v;render();break;
    case 'estSel':{const k=b.dataset.v,l=UI.estSel||[];UI.estSel=l.includes(k)?l.filter(x=>x!==k):[...l,k];render();break}
    case 'estSelTipo':{const ks=[...b.parentElement.querySelectorAll('.mat-chip')].map(x=>x.dataset.v),l=UI.estSel||[];
      UI.estSel=ks.every(k=>l.includes(k))?l.filter(x=>!ks.includes(x)):[...new Set([...l,...ks])];render();break}
    case 'estLimpar':UI.estSel=[];render();break;
    case 'opTipo':UI.opTipo=b.dataset.v;render();break;
    case 'novoTitulo':formTitulo(b.dataset.lado);break;case 'editTitulo':formTitulo(null,id);break;
    case 'baixar':formBaixa(id);break;case 'estornar':await estornar(id);break;case 'delTitulo':await delTitulo(id);break;
    case 'ocultar':UI.ocultar=!UI.ocultar;try{localStorage.setItem('3struza-ocultar',UI.ocultar?'1':'0')}catch(e){}render();break;
    case 'novaCompra':formOp('compras');break;case 'novaVenda':formOp('vendas');break;
    case 'novoOrc':formOp('orcamentos');break;case 'orcVenda':formOp('vendas',null,{orcId:id});break;case 'orcImp':orcamento(id);break;
    case 'orcFiltro':UI.orcFiltro=b.dataset.v;render();break;
    case 'novoAdiant':formAdiant(null,{tipo:b.dataset.t,parceiroId:b.dataset.p,vendaId:b.dataset.v});break;case 'editAdiant':formAdiant(id);break;
    case 'delAdiant':await delAdiant(id);break;case 'adImp':reciboAdiant(id);break;
    case 'editOp':formOp(b.dataset.col,id);break;case 'delOp':await delOp(b.dataset.col,id);break;
    case 'novoParc':formParc();break;case 'editParc':if(modalClose)modalClose();formParc(id);break;case 'verParc':verParc(id);break;
    case 'delParc':{const p=byId('parceiros',id);const usado=['compras','vendas','titulos','movimentos','orcamentos','adiantamentos'].some(c=>S[c].some(x=>x.parceiroId===id));
      if(usado){await ask('Cadastro em uso',`<b>${esc(p.nome)}</b> tem compras, vendas, orçamentos, adiantamentos, contas ou lançamentos de caixa vinculados e não pode ser excluído.`,[]);break}
      if(await ask('Excluir cadastro',`Excluir <b>${esc(p.nome)}</b>?`,[{label:'Excluir',cls:'danger',v:true}])){await del('parceiros',id);toast('Cadastro excluído')}break}
    case 'novoEquipe':formEquipe(null,b.dataset.v);break;case 'editEquipe':formEquipe(id);break;case 'delEquipe':await delEquipe(id);break;
    case 'eqSalario':lancarSalario(id);break;case 'eqPagar':pagarEquipe(id);break;
    case 'comPagar':await pagarComissao(id);break;
    case 'ajuste':formAjuste();break;
    case 'hist':verHist(b.dataset.col,id);break;
    case 'histMais':loadHist(false);break;
    case 'histRestaurar':{const h=HIST.rows.find(x=>x.hid===+id);if(!h||!h.antes)break;
      if(!await ask('Restaurar registro',`Recriar “${esc(descReg(h.col,h.antes))}” como estava antes de ser excluído?`+(h.col==='compras'||h.col==='vendas'?' As parcelas e lançamentos de caixa ligados a ela aparecem no histórico e podem ser restaurados um a um.':''),[{label:'Restaurar',cls:'pri',v:true}]))break;
      await put(h.col,{...h.antes,id:h.id});toast('Registro restaurado');break}
    case 'histToggle':UI.histOpen.has(+id)?UI.histOpen.delete(+id):UI.histOpen.add(+id);render();break;
    case 'histPer':UI.histPer=b.dataset.v;loadHist(true);break;
    case 'dispensar':(UI.dispensados||(UI.dispensados=new Set())).add(id);render();break;
    case 'delAjuste':if(await ask('Excluir ajuste','Excluir este ajuste de estoque?',[{label:'Excluir',cls:'danger',v:true}])){await del('ajustes',id);toast('Ajuste excluído')}break;
    case 'cfgRen':{const k=b.dataset.k,i=+b.dataset.i,old=cfg()[k][i];
      modal('Renomear',`<label class="fl">Novo nome para “${esc(old)}”<input name="v" value="${esc(old)}" required></label>`,{submit:'Renomear',onSubmit:async f=>{
        const v=fv(f,'v');if(!v)throw'Informe o nome.';if(v===old)return;const l=cfg()[k].slice();if(l.includes(v))throw'Esse nome já existe na lista.';
        l[i]=v;await saveCfg({[k]:l});
        const campo=k==='tipos'?'tipo':k==='cores'?'cor':'categoria';let n=0;
        if(campo==='categoria'){for(const col of ['movimentos','titulos'])for(const x of S[col].filter(x=>x.categoria===old)){await put(col,{...x,categoria:v});n++}}
        else{for(const col of ['compras','vendas'])for(const x of S[col].filter(x=>(x.itens||[]).some(it=>it[campo]===old))){await put(col,{...x,itens:x.itens.map(it=>it[campo]===old?{...it,[campo]:v}:it)});n++}
          for(const x of S.ajustes.filter(x=>x[campo]===old)){await put('ajustes',{...x,[campo]:v});n++}
          if(UI.estSel)UI.estSel=UI.estSel.map(x=>{const [t,c]=x.split(SEP);return campo==='tipo'?chaveMat(t===old?v:t,c):chaveMat(t,c===old?v:c)})}
        toast(`Renomeado${n?` · ${n} lançamento(s) atualizado(s)`:''}`)}});break}
    case 'cfgEmbDel':{const l=embalagens(true).map(e=>e.id===id?{...e,ativo:false}:e);if(!l.some(e=>e.ativo!==false))break;
      if(!await ask('Remover embalagem',`Tirar “${esc(embNome(id))}” da lista? Os lançamentos antigos continuam com ela.`,[{label:'Remover',cls:'danger',v:true}]))break;
      await saveCfg(cfgEmbPatch(l));toast('Embalagem removida');break}
    case 'cfgDel':{const k=b.dataset.k;const l=cfg()[k].slice();l.splice(+b.dataset.i,1);await saveCfg({[k]:l});break}
    case 'limparEx':{if(!await ask('Remover dados de exemplo','Todos os registros marcados como exemplo serão apagados. Os dados que você lançou continuam.',[{label:'Remover exemplos',cls:'danger',v:true}]))break;
      const usados=new Set();['movimentos','compras','vendas','titulos'].forEach(c=>S[c].filter(x=>!x.exemplo).forEach(x=>[x.contaId,x.contaDestinoId,x.parceiroId].forEach(v=>v&&usados.add(v))));
      let n=0,k=0;for(const col of COLS)for(const x of S[col].filter(x=>x.exemplo)){if((col==='contas'||col==='parceiros')&&usados.has(x.id)){await put(col,x);k++;continue}await del(col,x.id);n++}
      toast(n+' registros removidos'+(k?`, ${k} mantidos por estarem em uso`:''));break}
  }}catch(ex){console.error(ex);toast('Erro: '+(ex?.message||ex?.code||ex))}
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.nav a')){e.target.click()}});
document.addEventListener('change',e=>{const a=e.target.dataset?.act;
  if(a==='histUser'){UI.histUser=e.target.value;loadHist(true)}
  if(a==='histCol'){UI.histCol=e.target.value;loadHist(true)}
  if(a==='fConta'){UI.filtroConta=e.target.value;render()}
  if(a==='fForma'){UI.filtroForma=e.target.value;render()}
  if(a==='estZero'){UI.estZero=e.target.checked;render()}});
let bt=null;document.addEventListener('input',e=>{if(e.target.id==='busca'){UI.busca=e.target.value;clearTimeout(bt);bt=setTimeout(render,180)}});
document.addEventListener('submit',async e=>{const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();
  try{if(f.dataset.form==='cfgAdd'){const k=f.dataset.k;const v=f.elements.v.value.trim();if(!v)return;const l=cfg()[k];if(l.includes(v)){toast('Já existe');return}await saveCfg({[k]:[...l,v]});toast('Adicionado')}
  if(f.dataset.form==='cfgEmpresa'){const v=k=>f.elements[k].value.trim();await saveCfg({empresa:{nome:v('nome')||'3STRUZA',documento:v('documento'),endereco:v('endereco'),cidade:v('cidade'),uf:v('uf').toUpperCase()}});toast('Dados da empresa salvos')}
  if(f.dataset.form==='cfgEmb'){const l=embalagens(true).map(e=>{const n=f.elements['emb_nome_'+e.id];if(!n)return e;return{...e,nome:n.value.trim()||e.nome,peso:num(f.elements['emb_peso_'+e.id].value)}});
    const nn=f.elements.nova_nome.value.trim();if(nn){if(l.some(e=>e.ativo!==false&&e.nome.toLowerCase()===nn.toLowerCase())){toast('Essa embalagem já existe');return}
      const np=num(f.elements.nova_peso.value);if(np<=0){toast('Informe o peso padrão da nova embalagem');return}l.push({id:'e'+nid(),nome:nn,peso:np})}
    await saveCfg(cfgEmbPatch(l));toast(nn?'Embalagem adicionada':'Embalagens salvas')}}catch(ex){toast('Erro: '+(ex?.message||ex))}});

export {bt};
