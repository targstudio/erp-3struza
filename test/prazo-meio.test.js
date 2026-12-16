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

import {porExtenso} from '../src/util.js';
import {promissorias} from '../src/impressos.js';

describe('valor por extenso',()=>{
  it.each([[1,'um real'],[0.5,'cinquenta centavos'],[100,'cem reais'],[101.01,'cento e um reais e um centavo'],[1000,'mil reais'],
    [1500,'mil e quinhentos reais'],[11734,'onze mil, setecentos e trinta e quatro reais'],[12574.5,'doze mil, quinhentos e setenta e quatro reais e cinquenta centavos'],
    [2000000,'dois milhões de reais'],[1200300,'um milhão, duzentos mil e trezentos reais']])('%s',(v,t)=>expect(porExtenso(v)).toBe(t));
});

describe('nota promissória',()=>{
  beforeEach(()=>montar({...base(venda({forma:'credito',prazoMeio:'promissoria',contaId:'',pagamentos:[],parcelas:2})),
    parceiros:[{id:'cli',nome:'Cliente X',documento:'123.456.789-00',cliente:true,cidade:'Campinas',uf:'SP'}],
    config:[{id:'geral',empresa:{nome:'3STRUZA LTDA',documento:'12.345.678/0001-90',cidade:'Sumaré',uf:'SP'}}],
    titulos:[{id:'t1',lado:'receber',valor:1500,vencimento:'2027-01-10',parcela:1,totalParcelas:2,parceiroId:'cli',prazoMeio:'promissoria',ref:{col:'vendas',id:'v1'}},
      {id:'t2',lado:'receber',valor:1500,vencimento:'2027-02-10',parcela:2,totalParcelas:2,parceiroId:'cli',prazoMeio:'promissoria',ref:{col:'vendas',id:'v1'}}]}));

  it('sai uma nota por parcela, com cliente devedor e 3STRUZA credora',()=>{
    promissorias(['t2','t1']);
    const html=$('#impFrame').srcdoc;
    expect(html.match(/class="np"/g)).toHaveLength(2);
    expect(html.indexOf('Nº 1/2')).toBeLessThan(html.indexOf('Nº 2/2'));
    expect(html).toContain('No dia <b>10 de janeiro de 2027</b>');
    expect(html).toContain('a <b>3STRUZA LTDA</b>, CPF/CNPJ 12.345.678/0001-90');
    expect(html).toContain('mil e quinhentos reais');
    expect(html).toContain('123.456.789-00');
    expect(html).toContain('Sumaré/SP');
  });
});

describe('PIX a prazo e Promissória nas linhas de “Dividir em outra forma”',()=>{
  beforeEach(()=>montar(base(venda())));
  const linha=async(i,meio,valor,venc)=>{if(!$(`[data-pg="${i}"]`))$('#addPg').click();
    const r=()=>$(`[data-pg="${i}"]`);const m=r().querySelector('[data-pk=meio]');m.value=meio;m.dispatchEvent(new Event('change',{bubbles:true}));
    if(venc){const v=r().querySelector('[data-pk=venc]');v.value=venc;v.dispatchEvent(new Event('input',{bubbles:true}))}
    const val=r().querySelector('[data-pk=valor]');val.value=valor;val.dispatchEvent(new Event('input',{bubbles:true}))};

  it('PIX agora + PIX a prazo + Promissória: só o PIX entra no caixa, o resto vira conta a receber',async()=>{
    formOp('vendas','v1');
    await linha(0,'pix','1000');await linha(1,'pixprazo','1200','2027-01-15');await linha(2,'promissoria','800','2027-02-15');
    await salvarModal();
    const movs=S.movimentos.filter(m=>m.ref?.id==='v1');
    expect(movs).toHaveLength(1);expect(movs[0]).toMatchObject({id:'m1',valor:1000,meio:'pix'});
    const tits=S.titulos.filter(t=>t.ref?.id==='v1').sort((a,b)=>a.parcela-b.parcela);
    expect(tits.map(t=>[t.valor,t.vencimento,t.prazoMeio,t.lado,t.pago])).toEqual([[1200,'2027-01-15','pix','receber',false],[800,'2027-02-15','promissoria','receber',false]]);
    expect(S.vendas[0]).toMatchObject({forma:'misto',prazoMeio:''});
  });

  it('linha a prazo não mostra caixa, mostra vencimento',async()=>{
    formOp('vendas','v1');await linha(0,'pixprazo','3000');
    expect($('[data-pg="0"] [data-pk=contaId]')).toBeNull();
    expect($('[data-pg="0"] [data-pk=venc]').value).not.toBe('');
  });

  it('tudo em PIX a prazo: nada no caixa e a venda fica como PIX a prazo',async()=>{
    formOp('vendas','v1');await linha(0,'pixprazo','','2027-01-20');await salvarModal();
    expect(S.movimentos.filter(m=>m.ref?.id==='v1')).toHaveLength(0);
    expect(S.vendas[0]).toMatchObject({forma:'pixprazo',prazoMeio:'pix'});
    expect(S.titulos.filter(t=>t.ref?.id==='v1')).toHaveLength(1);
  });

  it('editar de novo mantém a parcela já recebida e não duplica',async()=>{
    formOp('vendas','v1');await linha(0,'pix','1000');await linha(1,'pixprazo','2000','2027-01-15');await salvarModal();
    const t=S.titulos.find(t=>t.ref?.id==='v1');t.pago=true;t.pagoEm='2027-01-15';
    formOp('vendas','v1');await salvarModal();
    const tits=S.titulos.filter(t=>t.ref?.id==='v1');
    expect(tits).toHaveLength(1);expect(tits[0]).toMatchObject({id:t.id,pago:true});
    expect(S.movimentos.filter(m=>m.ref?.id==='v1')).toHaveLength(1);
  });

  it('não deixa usar linha a prazo como entrada do Crédito (a prazo)',async()=>{
    formOp('vendas','v1');campo('forma','credito');campo('entrada','500');
    expect([...$('[data-pg="0"] [data-pk=meio]').options].map(o=>o.value)).not.toContain('pixprazo');
  });
});
