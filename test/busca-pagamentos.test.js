import {describe,it,expect,beforeEach} from 'vitest';
import {UI} from '../src/estado.js';
import {vCaixa,casaBusca} from '../src/telas/caixa.js';
import {montar,conta} from './ajuda.js';

const corpo=()=>{const h=vCaixa().html;return h.slice(h.indexOf('<tbody>'),h.indexOf('</tbody>'))};
describe('pesquisa de pagamentos em todos os caixas',()=>{
  beforeEach(()=>{montar({contas:[conta('a',0,{nome:'Itaú'}),conta('g',0,{tipo:'gaveta',nome:'Gaveta loja'})],
    parceiros:[{id:'p1',nome:'José Reciclagem',cliente:true}],vendas:[{id:'v1',numero:7,data:'2025-03-02',parceiroId:'p1',itens:[]}],movimentos:[
    {id:'m1',tipo:'entrada',valor:1500,contaId:'a',data:'2025-03-02',descricao:'Recebimento',parceiroId:'p1',ref:{col:'vendas',id:'v1'}},
    {id:'m2',tipo:'saida',valor:320.5,contaId:'g',data:'2026-12-01',descricao:'Frete caminhão'},
    {id:'m3',tipo:'entrada',valor:800,contaId:'g',data:'2026-12-05',descricao:'Recebimento cheque',meio:'cheque',pendente:true,parceiroId:'p1',cheque:{banco:'Bradesco',numero:'000123',bomPara:'2027-01-10'}}]});
    Object.assign(UI,{per:'mes',mes:'2026-12',filtroConta:'',filtroForma:'',busca:''})});
  it('sem pesquisa mostra só o período',()=>{const c=corpo();expect(c).toContain('Frete caminhão');expect(c).not.toContain('José Reciclagem')});
  it('acha pelo nome em outro ano e em outro caixa, sem acento',()=>{UI.busca='jose';const h=vCaixa().html;
    expect(h).toContain('2 lançamentos encontrados');expect(h).toContain('02/03/2025');expect(h).toContain('Cheque a compensar')});
  it('acha pelo valor em vários formatos',()=>{
    const m={tipo:'saida',valor:1500,descricao:'x'};
    for(const q of ['1500','1.500','1.500,00','R$1.500,00','1500,00'])expect(casaBusca(m,q)).toBe(true);
    expect(casaBusca(m,'150')).toBe(false);
    expect(casaBusca({tipo:'saida',valor:320.5,descricao:'x'},'320,50')).toBe(true);
  });
  it('acha pelo número do cheque, banco e nº da venda',()=>{
    UI.busca='bradesco 123';expect(corpo()).toContain('Recebimento cheque');
    UI.busca='venda 20250302';expect(corpo()).toContain('02/03/2025');
  });
  it('respeita o caixa escolhido e avisa quando não acha',()=>{
    UI.busca='frete';UI.filtroConta='a';expect(corpo()).toContain('Nada encontrado');
    UI.filtroConta='';expect(corpo()).toContain('Frete caminhão');
  });
});
