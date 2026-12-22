import {S,byId,cfg,del,put} from '../dados.js';
import {ask,fv,modal,toast} from '../modal.js';
import {formTitulo} from './titulo.js';
import {$,addDays,brl,esc,fd,fnum,nid,num,r2,today} from '../util.js';

/* --- vendedores e funcionários (coleção equipe) ---
   A mesma pessoa pode ser vendedor (ganha comissão por kg de PP grão vendido) e funcionário (recebe salário
   semanal ou mensal). O pagamento é lançado em Contas a pagar ou no Caixa com o campo equipeId. */
const SEMANA=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
const FREQ={semanal:'Semanal',mensal:'Mensal'};
const equipeAtiva=(papel)=>S.equipe.filter(e=>e.ativo!==false&&(!papel||e[papel])).sort((a,b)=>a.nome.localeCompare(b.nome));
// <option> de vendedores/funcionários; mantém o selecionado mesmo se inativo
function equipeOpts(sel,papel,vazio='—'){const l=equipeAtiva(papel);const at=sel&&!l.some(e=>e.id===sel)&&byId('equipe',sel)?[byId('equipe',sel)]:[];
  return `<option value="">${vazio}</option>`+[...l,...at].map(e=>`<option value="${e.id}" ${e.id===sel?'selected':''}>${esc(e.nome)}${papelTxt(e)?' · '+papelTxt(e):''}</option>`).join('')}
const papelTxt=e=>[e.vendedor&&'vendedor',e.funcionario&&'funcionário'].filter(Boolean).join(' e ');
// próxima data de pagamento do salário a partir de hoje (dia da semana ou dia do mês)
function proxPagamento(e,hoje=today()){
  if(e.freq==='semanal'){const[y,m,d]=hoje.split('-').map(Number);const dw=new Date(y,m-1,d).getDay();const alvo=Number.isInteger(+e.diaPag)&&e.diaPag!==''?+e.diaPag:5;return addDays(hoje,(alvo-dw+7)%7)}
  const dia=Math.min(28,Math.max(1,parseInt(e.diaPag)||5));const[y,m]=hoje.split('-').map(Number);
  const p2=n=>String(n).padStart(2,'0');let alvo=`${y}-${p2(m)}-${p2(dia)}`;if(alvo<hoje){const nm=m===12?1:m+1,ny=m===12?y+1:y;alvo=`${ny}-${p2(nm)}-${p2(dia)}`}return alvo}

function formEquipe(id,preset){
  const e=id?byId('equipe',id):{vendedor:preset==='vendedor',funcionario:preset==='funcionario',freq:'semanal',diaPag:5,ativo:true};
  modal(id?'Editar '+(e.vendedor&&!e.funcionario?'vendedor':e.funcionario&&!e.vendedor?'funcionário':'cadastro'):preset==='vendedor'?'Novo vendedor':preset==='funcionario'?'Novo funcionário':'Novo cadastro da equipe',`
    <div class="row"><label class="fl">Nome<input name="nome" id="eqNome" value="${esc(e.nome||'')}"></label><label class="fl">CPF<input name="documento" id="eqDoc" value="${esc(e.documento||'')}"></label></div>
    <div class="row"><label class="fl">Telefone / WhatsApp<input name="telefone" id="eqTel" value="${esc(e.telefone||'')}"></label><label class="fl">Chave PIX<input name="pix" id="eqPix" value="${esc(e.pix||'')}"></label></div>
    <div class="chk"><label><input type="checkbox" name="vendedor" ${e.vendedor?'checked':''}> Vendedor (ganha comissão nas vendas de PP grão)</label><label><input type="checkbox" name="funcionario" ${e.funcionario?'checked':''}> Funcionário (recebe salário)</label></div>
    <div class="box" id="eqVend"><div class="hint" style="font-weight:600">Comissão</div>
      <label class="fl">Comissão padrão (centavos por kg de PP grão vendido)<input name="comissaoKg" id="eqCom" inputmode="decimal" value="${num(e.comissaoKg)?fnum(e.comissaoKg,2):''}" placeholder="Ex.: 5 = R$ 0,05 por kg"></label>
      <span class="hint" id="eqComHint"></span></div>
    <div class="box" id="eqFunc"><div class="hint" style="font-weight:600">Salário</div>
      <div class="opts">${Object.entries(FREQ).map(([k,l])=>`<label><input type="radio" name="freq" value="${k}" ${(e.freq||'semanal')===k?'checked':''}>${l}</label>`).join('')}</div>
      <div class="row"><label class="fl" id="eqSalL">Valor por semana (R$)<input name="salario" id="eqSal" inputmode="decimal" value="${num(e.salario)?fnum(e.salario):''}"></label>
        <label class="fl" id="eqDiaS">Dia do pagamento<select name="diaSemana">${SEMANA.map((d,i)=>`<option value="${i}" ${String(e.freq==='semanal'?e.diaPag:5)===String(i)?'selected':''}>${d}</option>`).join('')}</select></label>
        <label class="fl" id="eqDiaM">Dia do mês do pagamento<input name="diaMes" inputmode="numeric" value="${e.freq==='mensal'?esc(String(e.diaPag||5)):'5'}"></label></div>
      <span class="hint">O salário entra em Contas a pagar pelo botão “Lançar salário” na lista de funcionários.</span></div>
    <div class="chk"><label><input type="checkbox" name="ativo" ${e.ativo!==false?'checked':''}> Ativo (aparece nas vendas e nos pagamentos)</label></div>
    <label class="fl">Observações<textarea name="obs" id="eqObs">${esc(e.obs||'')}</textarea></label>`,
  {onMount:f=>{const upd=()=>{$('#eqVend').hidden=!f.elements.vendedor.checked;$('#eqFunc').hidden=!f.elements.funcionario.checked;
      const sem=f.elements.freq.value==='semanal';$('#eqDiaS').hidden=!sem;$('#eqDiaM').hidden=sem;$('#eqSalL').firstChild.textContent=sem?'Valor por semana (R$)':'Valor por mês (R$)';
      const c=num(fv(f,'comissaoKg'));$('#eqComHint').textContent=c?`${fnum(c,2)} centavos = ${brl(c/100)} por kg. Uma venda de 10.000 kg de grão dá ${brl(c*100)} de comissão.`:'Você pode mudar o valor em cada venda.'};
    f.addEventListener('input',upd);f.addEventListener('change',upd);upd()},
   onSubmit:async f=>{const nome=fv(f,'nome');if(!nome)throw'Informe o nome.';
    const vendedor=f.elements.vendedor.checked,funcionario=f.elements.funcionario.checked;if(!vendedor&&!funcionario)throw'Marque se é vendedor, funcionário ou os dois.';
    const comissaoKg=num(fv(f,'comissaoKg'));if(comissaoKg<0)throw'Comissão inválida.';
    const freq=f.elements.freq.value||'semanal';const salario=r2(num(fv(f,'salario')));if(salario<0)throw'Salário inválido.';
    let diaPag=freq==='semanal'?+f.elements.diaSemana.value:parseInt(fv(f,'diaMes'));if(freq==='mensal'&&!(diaPag>=1&&diaPag<=31))throw'Informe o dia do mês do pagamento (1 a 31).';
    await put('equipe',{...e,id:id||nid(),nome,documento:fv(f,'documento'),telefone:fv(f,'telefone'),pix:fv(f,'pix'),vendedor,funcionario,comissaoKg,freq,salario,diaPag,ativo:f.elements.ativo.checked,obs:fv(f,'obs'),criadoEm:e.criadoEm||Date.now()});
    toast('Cadastro salvo')}});
}
// abre a conta a pagar do salário já preenchida (recorrente semanal ou mensal, renovando sozinha)
function lancarSalario(id){const e=byId('equipe',id);const sem=e.freq!=='mensal';
  formTitulo('pagar',null,{descricao:`Salário ${sem?'semanal':'mensal'} · ${e.nome}`,categoria:'Salários',equipeId:e.id,natureza:'fixa',valor:num(e.salario)||'',vencimento:proxPagamento(e),modo:sem?'semanal':'recorrente'})}
// lança um pagamento avulso (vale, adiantamento de salário, comissão) para a pessoa
function pagarEquipe(id){const e=byId('equipe',id);
  formTitulo('pagar',null,{descricao:`Pagamento · ${e.nome}`,categoria:e.funcionario?'Salários':'Comissões',equipeId:e.id,natureza:'variavel',vencimento:today(),modo:'unica'})}
async function delEquipe(id){const e=byId('equipe',id);
  const usado=S.vendas.some(v=>v.comissao?.equipeId===id)||S.titulos.some(t=>t.equipeId===id)||S.movimentos.some(m=>m.equipeId===id);
  if(usado){await ask('Cadastro em uso',`<b>${esc(e.nome)}</b> tem vendas com comissão ou pagamentos lançados. Para tirar das listas, edite e desmarque “Ativo”.`,[]);return}
  if(await ask('Excluir cadastro',`Excluir <b>${esc(e.nome)}</b>?`,[{label:'Excluir',cls:'danger',v:true}])){await del('equipe',id);toast('Cadastro excluído')}}

export {SEMANA,FREQ,equipeAtiva,equipeOpts,papelTxt,proxPagamento,formEquipe,lancarSalario,pagarEquipe,delEquipe};
