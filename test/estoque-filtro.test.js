import {describe,it,expect,beforeEach} from 'vitest';
import {UI} from '../src/estado.js';
import {vEstoque,chaveMat} from '../src/telas/estoque.js';
import {montar,item} from './ajuda.js';

const tela=()=>{const d=document.createElement('div');d.innerHTML=vEstoque().html;return d};
const linhas=d=>[...d.querySelectorAll('.card table')[0].querySelectorAll('tbody tr')].map(tr=>tr.cells[0].textContent+' '+tr.cells[1].textContent);

describe('estoque com vários materiais selecionados',()=>{
  beforeEach(()=>{montar({compras:[{id:'c1',numero:1,data:'2026-11-01',parceiroId:'',itens:[
    item('PP Moído','Preto',1000,3),item('PP Moído','Branco',500,3.6),item('PP Moído','Azul',200,3),item('PP Granulado','Preto',300,6)]}]});UI.estSel=[]});

  it('sem seleção mostra todos os materiais',()=>{
    expect(linhas(tela())).toHaveLength(4);
  });

  it('mostra só os materiais escolhidos, com total, custo médio e movimentação da seleção',()=>{
    UI.estSel=[chaveMat('PP Moído','Preto'),chaveMat('PP Moído','Branco')];
    const d=tela();
    expect(linhas(d).sort()).toEqual(['PP Moído Branco','PP Moído Preto']);
    const foot=d.querySelector('tfoot').textContent;
    expect(foot).toContain('Total da seleção');
    expect(foot).toContain('1.500');
    expect(foot).toContain('3,20'); // (3000+1800)/1500
    expect(d.querySelectorAll('.mat-chip.on')).toHaveLength(2);
    expect(d.querySelector('.mat-res').textContent).toContain('PP Moído Preto + PP Moído Branco');
    const kx=[...d.querySelectorAll('.card table')[1].querySelectorAll('tbody tr')];
    expect(kx).toHaveLength(2);
  });

  it('não mostra custo médio quando a seleção mistura tipos',()=>{
    UI.estSel=[chaveMat('PP Moído','Preto'),chaveMat('PP Granulado','Preto')];
    const d=tela();
    expect(linhas(d)).toHaveLength(2);
    expect(d.querySelector('.mat-res').textContent).not.toContain('Custo médio');
  });

  it('o nome do tipo aparece marcado quando todas as cores dele estão escolhidas',()=>{
    UI.estSel=['Preto','Branco','Azul'].map(c=>chaveMat('PP Moído',c));
    expect([...tela().querySelectorAll('.mat-tipo.on')].map(b=>b.textContent)).toEqual(['PP Moído']);
  });
});
