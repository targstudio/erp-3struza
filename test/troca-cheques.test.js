import {describe,it,expect,beforeEach} from 'vitest';
import {S} from '../src/dados.js';
import {formTroca,desfazerTroca} from '../src/forms/troca.js';
import {chequesPendentes,statusCheque} from '../src/cheques.js';
import {creditoCliente,saldoConta} from '../src/regras.js';
import {vCheques} from '../src/telas/cheques.js';
import {vTitulos} from '../src/telas/titulos.js';
import {addDays,today} from '../src/util.js';
import {montar,conta,salvarModal} from './ajuda.js';

const q=s=>document.querySelector(s);const qa=s=>[...document.querySelectorAll(s)];
const muda=(el,v)=>{if(el.type==='checkbox'||el.type==='radio')el.checked=v;else el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))};
const tick=()=>new Promise(r=>setTimeout(r,0));
const hoje=today();
const chq=(id,vendaId,valor,bom,extra={})=>({id,tipo:'entrada',data:addDays(hoje,-20),valor,contaId:'gaveta',meio:'cheque',parceiroId:'cli',categoria:'Venda de material',
  descricao:'Venda '+vendaId,cheque:{titular:'terceiro',nome:'Fulano',banco:'BB',numero:id,bomPara:bom},pendente:true,venceEm:bom,prazos:[{de:bom,para:addDays(bom,5),em:hoje,motivo:'Devolvido pelo banco'}],ref:{col:'vendas',id:vendaId},...extra});
const base=()=>({contas:[conta('banco',0),conta('gaveta',0,{tipo:'gaveta'})],parceiros:[{id:'cli',nome:'Cliente X',cliente:true}],
  vendas:[{id:'v1',numero:1,data:addDays(hoje,-20),parceiroId:'cli',total:3000,forma:'cheque',itens:[]},{id:'v2',numero:2,data:addDays(hoje,-20),parceiroId:'cli',total:2000,forma:'cheque',itens:[]}],
  movimentos:[chq('c1','v1',1500,addDays(hoje,-10)),chq('c2','v1',1500,addDays(hoje,-5)),chq('c3','v2',1000,addDays(hoje,-8)),chq('c4','v2',1000,addDays(hoje,-3))]});

// preenche a linha i de pagamento
function linha(i,meio,valor,o={}){let r=qa('#pgRows [data-pg]')[i];
  if(r.querySelector('[data-pk=meio]').value!==meio){muda(r.querySelector('[data-pk=meio]'),meio);r=qa('#pgRows [data-pg]')[i]}
  if(valor!==undefined)muda(r.querySelector('[data-pk=valor]'),valor);
  if(meio==='cheque'){muda(r.querySelector('[data-ck=numero]'),o.numero||'9'+i);muda(r.querySelector('[data-ck=bomPara]'),o.bom||addDays(hoje,30))}
  if(o.venc)muda(r.querySelector('[data-pk=venc]'),o.venc)}
const marcarTodos=()=>qa('[name=dev]').forEach(c=>{if(!c.checked)muda(c,true)});
const novaLinha=()=>q('#addPg').click();

describe('troca de cheques devolvidos',()=>{
  beforeEach(()=>montar(base()));

  it('lista os cheques do cliente e marca o que voltou',()=>{
    formTroca('c1');
    expect(qa('[name=dev]').length).toBe(4);
    expect(qa('[name=dev]:checked').map(c=>c.value)).toEqual(['c1']);
    expect(q('#trDev').textContent).toContain('1.500,00');
  });

  it('4 cheques voltaram e o cliente pagou 4 novos, com valor a mais que vira adiantamento',async()=>{
    formTroca('c1');marcarTodos();await tick();
    expect(q('#trDev').textContent).toContain('5.000,00');
    linha(0,'cheque','1.000,00',{bom:addDays(hoje,10)});
    for(const [i,v,d] of [[1,'1.500,00',20],[2,'1.500,00',40],[3,'2.000,00',60]]){novaLinha();linha(i,'cheque',v,{bom:addDays(hoje,d)})}
    await tick();
    expect(q('#trDif').textContent).toContain('1.000,00 a mais');
    expect(q('#trSobra').hidden).toBe(false);
    await salvarModal();
    expect(S.trocas).toHaveLength(1);
    expect(S.trocas[0]).toMatchObject({valorDevolvido:5000,valorNovo:6000,sobra:1000,destino:'adiantamento'});
    // os que voltaram saem de "a compensar" e de Contas a receber
    for(const id of ['c1','c2','c3','c4'])expect(statusCheque(S.movimentos.find(m=>m.id===id))).toBe('devolvido');
    expect(chequesPendentes().map(m=>m.cheque.bomPara).sort()).toEqual([10,20,40,60].map(d=>addDays(hoje,d)));
    expect(chequesPendentes().every(m=>m.ref.col==='trocas')).toBe(true);
    expect(creditoCliente('cli')).toBe(1000);
    expect(S.adiantamentos[0]).toMatchObject({valor:1000,trocaId:S.trocas[0].id,forma:'troca'});
    expect(saldoConta('gaveta')).toBe(0);
    expect(vTitulos('receber').html).not.toContain('Venda v1');
    expect(vCheques().html).toContain('Devolvidos');
  });

  it('com valor a menos, pede como o cliente quitou e aceita PIX e promissória',async()=>{
    formTroca('c3');muda(qa('[name=dev]').find(c=>c.value==='c4'),true);
    linha(0,'cheque','1.200,00');await tick();
    expect(q('#trDif').textContent).toMatch(/Faltam R\$\s800,00/);
    expect(q('#trDif').textContent).toContain('Como o cliente quitou');
    await expect(salvarModal()).rejects.toThrow(/Faltam/);
    q('[data-trq=pix]').click();
    const r=qa('#pgRows [data-pg]');expect(r.length).toBe(2);
    muda(r[1].querySelector('[data-pk=valor]'),'300,00');await tick();
    q('[data-trq=promissoria]').click();
    linha(2,'promissoria',undefined,{venc:addDays(hoje,45)});await tick();
    expect(q('#trDif').textContent).toContain('Valores conferem');
    await salvarModal();
    expect(S.trocas[0]).toMatchObject({valorDevolvido:2000,valorNovo:2000,sobra:0});
    expect(S.titulos).toHaveLength(1);
    expect(S.titulos[0]).toMatchObject({lado:'receber',valor:500,vencimento:addDays(hoje,45),prazoMeio:'promissoria'});
    expect(saldoConta('banco')+saldoConta('gaveta')).toBe(300);
  });

  it('troco devolvido na hora sai do caixa',async()=>{
    S.movimentos.push({id:'e0',tipo:'entrada',data:hoje,valor:500,contaId:'gaveta',meio:'dinheiro'});
    formTroca('c3');linha(0,'cheque','1.200,00');await tick();
    muda(q('[name=destino][value=troco]'),true);await tick();
    expect(q('#trTroco').hidden).toBe(false);
    muda(q('[name=trocoConta]'),'gaveta');
    await salvarModal();
    expect(saldoConta('gaveta')).toBe(300);
    expect(creditoCliente('cli')).toBe(0);
  });

  it('usa o crédito de adiantamento do cliente para cobrir o que falta',async()=>{
    S.adiantamentos.push({id:'a1',numero:1,tipo:'entrada',parceiroId:'cli',valor:400,data:hoje});
    formTroca('c3');muda(q('#trUsaCred'),true);muda(q('#trUso'),'400,00');
    linha(0,'cheque','600,00');await tick();
    expect(q('#trDif').textContent).toContain('Valores conferem');
    await salvarModal();
    expect(creditoCliente('cli')).toBe(0);
  });

  it('cheque já compensado sai do saldo, e desfazer a troca volta tudo',async()=>{
    const c=S.movimentos.find(m=>m.id==='c1');
    Object.assign(c,{compensadoEm:hoje,data:hoje,contaId:'banco',dataOrig:c.data,contaOrig:'gaveta'});delete c.pendente;
    expect(saldoConta('banco')).toBe(1500);
    formTroca('c1');linha(0,'cheque','2.000,00');
    await salvarModal();
    expect(saldoConta('banco')).toBe(0);
    expect(creditoCliente('cli')).toBe(500);
    const id=S.trocas[0].id;
    const p=desfazerTroca(id);await tick();q('[data-ans="0"]').click();await p;
    expect(S.trocas).toHaveLength(0);expect(S.adiantamentos).toHaveLength(0);
    const c1=S.movimentos.find(m=>m.id==='c1');
    expect(c1.devolvido).toBeUndefined();expect(c1.compensadoEm).toBe(hoje);expect(saldoConta('banco')).toBe(1500);
    expect(S.movimentos.filter(m=>m.ref?.col==='trocas')).toHaveLength(0);
  });
});
