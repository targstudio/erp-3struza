import {describe,it,expect,beforeEach} from 'vitest';
import {S} from '../src/dados.js';
import {formOp} from '../src/forms/operacao.js';
import {montar,conta,item,salvarModal} from './ajuda.js';

const $=s=>document.querySelector(s);
const campo=(nome,valor)=>{const f=$('#modalRoot form');const el=f.elements[nome];
  if(el instanceof RadioNodeList){[...el].forEach(r=>r.checked=r.value===valor);[...el].find(r=>r.checked)?.dispatchEvent(new Event('change',{bubbles:true}))}
  else{el.value=valor;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))}};
const venda=(extra={})=>({id:'v1',numero:1,data:'2026-12-10',parceiroId:'cli',itens:[item('PP Moído','Preto',1000,3)],total:3000,totalMat:3000,forma:'pix',contaId:'banco',pagamentos:[{meio:'pix',contaId:'banco',valor:3000}],entrada:0,parcelas:0,impostoPct:0,...extra});
const base=v=>({contas:[conta('banco',0)],parceiros:[{id:'cli',nome:'Cliente X',cliente:true}],
  compras:[{id:'c1',numero:1,data:'2026-09-01',parceiroId:'cli',total:10000,forma:'pix',itens:[item('PP Moído','Preto',5000,2)]}],vendas:[v],
  movimentos:v.forma==='pix'?[{id:'m1',tipo:'entrada',valor:3000,contaId:'banco',data:'2026-12-10',meio:'pix',ref:{col:'vendas',id:'v1'}}]:[]});

describe('crédito a prazo: PIX a prazo ou promissória',()=>{
  beforeEach(()=>montar(base(venda())));

  it('venda a prazo guarda a forma das parcelas na venda e nas parcelas',async()=>{
    formOp('vendas','v1');campo('forma','credito');campo('parcelas','2');campo('prazoMeio','promissoria');
    await salvarModal();
    expect(S.vendas[0]).toMatchObject({forma:'credito',prazoMeio:'promissoria'});
    expect(S.titulos).toHaveLength(2);
    expect(S.titulos.every(t=>t.prazoMeio==='promissoria')).toBe(true);
  });

  it('PIX a prazo vem marcado por padrão numa venda nova',()=>{
    formOp('vendas');
    expect($('#modalRoot form').elements.prazoMeio.value).toBe('pix');
  });

  it('passar uma venda para a prazo sem a forma das parcelas não salva',async()=>{
    formOp('vendas','v1');campo('forma','credito');
    [...$('#modalRoot form').elements.prazoMeio].forEach(r=>r.checked=false);
    await expect(salvarModal()).rejects.toThrow(/PIX a prazo ou Promissória/);
  });

  it('venda à vista não guarda forma a prazo',async()=>{
    formOp('vendas','v1');await salvarModal();
    expect(S.vendas[0].prazoMeio).toBe('');
  });
});

describe('venda a prazo antiga, sem forma das parcelas',()=>{
  beforeEach(()=>montar({...base(venda({forma:'credito',contaId:'',pagamentos:[],parcelas:2,primeiroVenc:'2027-01-10'})),
    titulos:[{id:'t1',lado:'receber',valor:1500,vencimento:'2027-01-10',parcela:1,totalParcelas:2,grupo:'g',pago:true,pagoEm:'2027-01-10',ref:{col:'vendas',id:'v1'}},
      {id:'t2',lado:'receber',valor:1500,vencimento:'2027-02-10',parcela:2,totalParcelas:2,grupo:'g',pago:false,ref:{col:'vendas',id:'v1'}}]}));

  it('salva sem escolher (nada muda) e, ao escolher, marca só a parcela em aberto',async()=>{
    formOp('vendas','v1');await salvarModal();
    expect(S.vendas[0].prazoMeio).toBe('');
    formOp('vendas','v1');campo('prazoMeio','pix');await salvarModal();
    expect(S.vendas[0].prazoMeio).toBe('pix');
    expect(S.titulos.find(t=>t.id==='t2').prazoMeio).toBe('pix');
    expect(S.titulos.find(t=>t.id==='t1').prazoMeio).toBeUndefined();
  });
});
