import {describe,it,expect,beforeEach} from 'vitest';
import {custosMedios,margemVenda,estoque} from '../src/regras.js';
import {montar,item} from './ajuda.js';
import {S} from '../src/dados.js';

// caso real do PP moído preto: estoque inicial e compras de outubro a 3,50, vendido quase tudo em novembro,
// depois só compras a 3,20 e 3,00. A média de tudo desde o início dava 3,32; o estoque de hoje custou ~3,15.
const C=(id,data,kg,p,t=0)=>({id,data,criadoEm:t,itens:[item('PP Moído','Preto',kg,p)]});
const dados=()=>({
  ajustes:[{id:'a1',data:'2026-10-24',criadoEm:1,sentido:'entrada',tipo:'PP Moído',cor:'Preto',embalagem:'saco',qtd:65,pesoUn:25,kg:1625,custoKg:3.5}],
  compras:[C('k1','2026-10-30',650,3.5),C('k2','2026-10-30',75,3.5),C('k3','2026-11-10',450,3.2),C('k4','2026-11-10',275,3.2),
    C('k5','2026-11-19',400,3.2),C('k6','2026-11-19',125,3.2),C('k7','2026-12-02',125,3.2),C('k8','2026-12-02',550,3.2),
    {id:'k9',data:'2026-12-08',itens:[item('PP Moído','Preto',50,3.2),item('PP Moído','Preto',375,3)]},C('k10','2026-12-08',500,3.2)],
  vendas:[{id:'v1',data:'2026-10-26',total:1750,itens:[item('PP Moído','Preto',500,3.5)]},
    {id:'v2',data:'2026-11-25',total:10230,itens:[item('PP Moído','Preto',3100,3.3)]}],
});

describe('custo médio móvel',()=>{
  beforeEach(()=>montar(dados()));
  it('o material caro que já foi vendido não pesa no custo do estoque de hoje',()=>{
    // 725×3,20 + 375×3,00 + 500×3,20 = 5045 / 1600 kg
    expect(custosMedios().get('PP Moído|Preto')).toBeCloseTo(5045/1600,6);
    expect(custosMedios().get('PP Moído|Preto')).toBeLessThanOrEqual(3.2);
    const es=estoque().filter(x=>x.tipo==='PP Moído');
    expect(es.reduce((a,x)=>a+x.kg,0)).toBe(1600);es.forEach(e=>expect(e.custoKg).toBeCloseTo(3.153,3));
  });
  it('cada venda usa o custo médio da data em que saiu',()=>{
    // em 25/11 havia 1850 kg a 3,50 e 1250 kg a 3,20 = 10475 / 3100
    const m=margemVenda(S.vendas.find(v=>v.id==='v2'));
    expect(m.custoMat).toBeCloseTo(10475,0);
    expect(margemVenda(S.vendas.find(v=>v.id==='v1')).custoMat).toBe(1750);
  });
  it('venda nova (sem id) usa o custo de hoje',()=>{
    expect(margemVenda({total:0,itens:[item('PP Moído','Preto',100,4)]}).custoMat).toBeCloseTo(315.31,2);
  });
  it('compra que chega com o estoque zerado começa a média do zero',()=>{
    S.vendas.push({id:'v3',data:'2026-12-09',itens:[item('PP Moído','Preto',1600,4)]});
    S.compras.push(C('k11','2026-12-10',100,2.9));
    expect(custosMedios().get('PP Moído|Preto')).toBe(2.9);
  });
});
