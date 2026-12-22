import {describe,it,expect,beforeEach} from 'vitest';
import {S} from '../src/dados.js';
import {formOp,delOp,pagarComissao} from '../src/forms/operacao.js';
import {formEquipe,lancarSalario} from '../src/forms/equipe.js';
import {formBaixa,formTitulo} from '../src/forms/titulo.js';
import {comissaoTit,comissoesMes,embNome,embalagens,genTitulos,kgGrao,linked} from '../src/regras.js';
import {relDados} from '../src/telas/relatorios.js';
import {vTitulos} from '../src/telas/titulos.js';
import {vCadastros} from '../src/telas/cadastros.js';
import {vOps} from '../src/telas/operacoes.js';
import {UI} from '../src/estado.js';
import {montar,conta,item,salvarModal} from './ajuda.js';

const $=s=>document.querySelector(s);
const campo=(nome,valor)=>{const f=$('#modalRoot form');const el=f.elements[nome];
  if(el instanceof RadioNodeList){[...el].forEach(r=>r.checked=r.value===valor);[...el].find(r=>r.checked).dispatchEvent(new Event('change',{bubbles:true}))}
  else if(el.type==='checkbox'){el.checked=!!valor;el.dispatchEvent(new Event('change',{bubbles:true}))}
  else{el.value=valor;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))}};

const base=()=>({
  contas:[conta('banco',0)],
  parceiros:[{id:'cli',nome:'Cliente X',cliente:true}],
  equipe:[{id:'ven',nome:'João Vendedor',vendedor:true,comissaoKg:5,ativo:true},{id:'fun',nome:'Maria',funcionario:true,freq:'semanal',salario:600,diaPag:5,ativo:true}],
  compras:[{id:'c1',numero:1,data:'2026-09-01',parceiroId:'cli',total:20000,forma:'pix',itens:[item('PP Granulado','Preto',5000,3),item('PP Moído','Preto',5000,1)]}],
  vendas:[{id:'v1',numero:7,data:'2026-12-10',parceiroId:'cli',itens:[item('PP Granulado','Preto',2000,5),item('PP Moído','Preto',1000,3)],total:13000,totalMat:13000,forma:'pix',contaId:'banco',pagamentos:[{meio:'pix',contaId:'banco',valor:13000}],entrada:0,parcelas:0,frete:null,impostoPct:0}],
  movimentos:[{id:'mv1',tipo:'entrada',valor:13000,contaId:'banco',data:'2026-12-10',ref:{col:'vendas',id:'v1'}}],
});

describe('comissão do vendedor na venda de grão',()=>{
  beforeEach(()=>montar(base()));

  it('calcula centavos por kg só sobre o PP grão e lança em contas a pagar',async()=>{
    formOp('vendas','v1');campo('comVend','ven');
    expect($('#modalRoot form').elements.comCent.value).toBe('5');
    expect($('#comHint').textContent).toMatch(/R\$\s100,00/);
    campo('comData','2026-12-20');await salvarModal();
    const v=S.vendas[0];
    expect(v.comissao).toMatchObject({equipeId:'ven',centavosKg:5,kg:2000,valor:100,pagarEm:'2026-12-20',lancar:true});
    const t=comissaoTit('v1');
    expect(t).toMatchObject({lado:'pagar',valor:100,vencimento:'2026-12-20',equipeId:'ven',categoria:'Comissões',pago:false});
    // não é parcela da venda
    expect(linked('v1').tit).toHaveLength(0);
    expect(S.movimentos.filter(m=>m.ref?.col==='vendas')).toHaveLength(1);
  });

  it('sem "lançar já", só lança quando clicar em Pagar comissão; a venda mostra que foi paga',async()=>{
    formOp('vendas','v1');campo('comVend','ven');campo('comCent','10');campo('comLancar',false);await salvarModal();
    expect(comissaoTit('v1')).toBeUndefined();
    expect(S.vendas[0].comissao.valor).toBe(200);
    await pagarComissao('v1');
    expect(comissaoTit('v1')).toMatchObject({valor:200,pago:false});
    await salvarModal(); // modal de pagamento
    const t=comissaoTit('v1');expect(t.pago).toBe(true);
    const mv=S.movimentos.find(m=>m.ref?.id===t.id);expect(mv).toMatchObject({tipo:'saida',valor:200,equipeId:'ven',categoria:'Comissões'});
    UI.mes='2026-12';
    expect(vOps('vendas').html).toContain('Comissão paga');
  });

  it('não muda o valor de comissão já paga',async()=>{
    formOp('vendas','v1');campo('comVend','ven');await salvarModal();
    formBaixa(comissaoTit('v1').id);await salvarModal();
    formOp('vendas','v1');campo('comCent','8');
    await expect(salvarModal()).rejects.toThrow(/já foi paga/);
  });

  it('editar a venda atualiza a comissão em aberto; tirar o vendedor apaga',async()=>{
    formOp('vendas','v1');campo('comVend','ven');await salvarModal();
    formOp('vendas','v1');campo('comCent','7');await salvarModal();
    expect(comissaoTit('v1').valor).toBe(140);
    expect(S.titulos.filter(t=>t.ref?.comissao)).toHaveLength(1);
    formOp('vendas','v1');campo('comVend','');await salvarModal();
    expect(comissaoTit('v1')).toBeUndefined();
    expect(S.vendas[0].comissao).toBeNull();
  });

  it('excluir a venda apaga a comissão',async()=>{
    formOp('vendas','v1');campo('comVend','ven');await salvarModal();
    const p=delOp('vendas','v1');await new Promise(r=>setTimeout(r,0));
    document.querySelector('[data-ans="0"]').click();await p;
    expect(S.titulos).toHaveLength(0);
  });

  it('resumo do mês por vendedor em contas a pagar',async()=>{
    formOp('vendas','v1');campo('comVend','ven');await salvarModal();
    expect(comissoesMes('2026-12')).toEqual([{equipeId:'ven',vendas:1,kg:2000,valor:100,pago:0,aberto:100}]);
    UI.mes='2026-12';const h=vTitulos('pagar').html;
    expect(h).toContain('Comissões das vendas de dezembro');expect(h).toContain('João Vendedor');
  });

  it('kg de grão ignora moído',()=>{expect(kgGrao([item('PP Granulado','A',100,1),item('PP Moído','A',50,1)])).toBe(100)});
});

describe('vendedores, funcionários e salários',()=>{
  beforeEach(()=>montar(base()));

  it('cadastra funcionário mensal pela tela de cadastros',async()=>{
    formEquipe(null,'funcionario');campo('nome','Pedro');campo('freq','mensal');campo('salario','2500');campo('diaMes','10');await salvarModal();
    expect(S.equipe.find(e=>e.nome==='Pedro')).toMatchObject({funcionario:true,vendedor:false,freq:'mensal',salario:2500,diaPag:10});
    UI.cadFiltro='funcionario';const h=vCadastros().html;expect(h).toContain('Pedro');expect(h).toContain('Lançar salário');
  });

  it('salário semanal vira conta a pagar toda semana, ligada ao funcionário',async()=>{
    lancarSalario('fun');
    const f=$('#modalRoot form');expect(f.elements.modo.value).toBe('semanal');expect(f.elements.equipeId.value).toBe('fun');
    campo('vencimento','2026-12-18');campo('renova',false);campo('n','4');await salvarModal();
    const ts=S.titulos.filter(t=>t.equipeId==='fun').sort((a,b)=>a.vencimento.localeCompare(b.vencimento));
    expect(ts.map(t=>t.vencimento)).toEqual(['2026-12-18','2026-12-25','2027-01-01','2027-01-08']);
    expect(ts[0]).toMatchObject({categoria:'Salários',valor:600,freq:'semanal'});
  });

  it('relatório soma salário, comissão e os dois por pessoa',async()=>{
    S.equipe[0].funcionario=true;
    formOp('vendas','v1');campo('comVend','ven');await salvarModal();
    formBaixa(comissaoTit('v1').id);campo('data','2026-12-15');await salvarModal();
    formTitulo('pagar',null,{descricao:'Salário João',categoria:'Salários',equipeId:'ven',modo:'unica',valor:1000,vencimento:'2026-12-15'});await salvarModal();
    formBaixa(S.titulos.find(t=>t.descricao==='Salário João').id);campo('data','2026-12-16');await salvarModal();
    UI.mes='2026-12';UI.per='mes';
    const e=relDados().equipe.find(x=>x.id==='ven');
    expect(e).toMatchObject({salario:1000,comissao:100,total:1100,gerada:100,kg:2000});
  });

  it('genTitulos semanal soma 7 dias',()=>{
    expect(genTitulos({freq:'semanal'},'recorrente',3,10,'2026-12-28').map(t=>t.vencimento)).toEqual(['2026-12-28','2027-01-04','2027-01-11']);
  });
});

describe('embalagens nas configurações',()=>{
  beforeEach(()=>montar({config:[{id:'geral',pesoSaco:20,pesoBag:1200}]}));
  it('sem lista salva, usa saco e big bag com os pesos antigos',()=>{
    expect(embalagens().map(e=>[e.id,e.peso])).toEqual([['saco',20],['bigbag',1200]]);
    expect(embNome('bigbag')).toBe('Big Bag');expect(embNome('granel')).toBe('Granel');
  });
  it('embalagem nova aparece na venda com o peso padrão; removida fica com o nome',()=>{
    S.config[0].embalagens=[{id:'saco',nome:'Saco',peso:25},{id:'bigbag',nome:'Big Bag',peso:1000},{id:'e1',nome:'Bag 750',peso:750,ativo:false},{id:'e2',nome:'Saco 30',peso:30}];
    formOp('compras');const sel=$('#itRows select[data-k=embalagem]');
    expect([...sel.options].map(o=>o.value)).toEqual(['saco','bigbag','e2','granel']);
    sel.value='e2';sel.dispatchEvent(new Event('change',{bubbles:true}));
    expect($('#itRows [data-k=pesoUn]').value).toBe('30');
    expect(embNome('e1')).toBe('Bag 750');
  });
});
