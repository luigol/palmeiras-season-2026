// Aba Jogadores: soma os números de cada jogador nos jogos da seleção (campeonato e mando).
// Como a soma é feita aqui, jogo a jogo, "Todos" junta os campeonatos, o que a página da ESPN não faz.
// O jogo ao vivo fica de fora: os números ainda vão mudar.

// Colunas possíveis. v lê o valor do jogador já somado; porComp (números da ESPN somados) marca as que
// mostram a divisão por campeonato.
const COLUNAS_JOG = {
  j:   { rot: 'J',   nome: 'Jogos', v: a => a.j },
  tit: { rot: 'TIT', nome: 'Jogos como titular', v: a => a.tit },
  g:   { rot: 'G',   nome: 'Gols', v: a => a.st.totalGoals || 0, porComp: 'totalGoals' },
  a:   { rot: 'A',   nome: 'Assistências', v: a => a.st.goalAssists || 0, porComp: 'goalAssists' },
  ga:  { rot: 'G+A', nome: 'Participação em gols (gols + assistências)', v: a => (a.st.totalGoals || 0) + (a.st.goalAssists || 0),
         porComp: ['totalGoals', 'goalAssists'] },
  fin: { rot: 'FIN', nome: 'Finalizações', v: a => a.st.totalShots || 0 },
  ng:  { rot: 'NG',  nome: 'Finalizações no gol', v: a => a.st.shotsOnTarget || 0 },
  ca:  { rot: 'CA',  nome: 'Cartões amarelos', v: a => a.st.yellowCards || 0, porComp: 'yellowCards' },
  cv:  { rot: 'CV',  nome: 'Cartões vermelhos', v: a => a.st.redCards || 0, porComp: 'redCards' },
  fc:  { rot: 'FC',  nome: 'Faltas cometidas', v: a => a.st.foulsCommitted || 0 },
  fs:  { rot: 'FS',  nome: 'Faltas sofridas', v: a => a.st.foulsSuffered || 0 },
};

// Cada visão é uma ou mais tabelas. chaves: ordem e critério de empate na posição (todas iguais = mesma posição).
// filtro: quem entra; ordenavel: o cabeçalho troca a coluna de ordenação; largo: ocupa a linha inteira da grade.
const VISOES_JOG = {
  gols: [
    { titulo: 'Artilharia', colunas: ['j', 'g'], chaves: ['g'], filtro: a => a.st.totalGoals > 0, vazio: 'Nenhum gol nesta seleção.' },
    { titulo: 'Assistências', colunas: ['j', 'a'], chaves: ['a'], filtro: a => a.st.goalAssists > 0, vazio: 'Nenhuma assistência nesta seleção.' },
    { titulo: 'Participação em gols', colunas: ['j', 'g', 'a', 'ga'], chaves: ['ga'], largo: true,
      filtro: a => a.st.totalGoals > 0 || a.st.goalAssists > 0, vazio: 'Nenhuma participação em gol nesta seleção.' },
  ],
  cartoes: [
    { titulo: 'Cartões', colunas: ['j', 'ca', 'cv', 'fc'], chaves: ['ca', 'cv'], ordenavel: true,
      filtro: a => a.st.yellowCards > 0 || a.st.redCards > 0, vazio: 'Nenhum cartão nesta seleção.' },
  ],
  rendimento: [
    { titulo: 'Rendimento', colunas: ['j', 'tit', 'g', 'a', 'ga', 'fin', 'ng', 'fs'], chaves: ['j'], ordenavel: true,
      filtro: () => true, vazio: 'Nenhum jogador nesta seleção.' },
  ],
};

// Ordenação escolhida no cabeçalho, por visão (não é salva: ao recarregar volta ao padrão)
const ordemJog = {};

function agregarJogadores(jogos) {
  const mapa = new Map();
  let semEscalacao = 0;
  for (const jogo of jogos) {
    if (!jogo.jogadores) { semEscalacao++; continue; }
    for (const p of jogo.jogadores) {
      let a = mapa.get(p.id);
      if (!a) mapa.set(p.id, a = { id: p.id, nome: p.nome, j: 0, tit: 0, st: {}, porComp: {} });
      a.nome = p.nome; // jogos em ordem cronológica: fica o nome mais recente
      a.j++;
      if (p.titular) a.tit++;
      const comp = a.porComp[jogo.liga] ||= {};
      for (const [k, v] of Object.entries(p.st)) {
        a.st[k] = (a.st[k] || 0) + v;
        comp[k] = (comp[k] || 0) + v;
      }
    }
  }
  return { jogadores: [...mapa.values()], semEscalacao };
}

// Ex.: "Brasileirão 6 · Libertadores 3 · Copa do Brasil 1", na ordem da lateral.
// stats: um nome da ESPN ou uma lista deles, somados (G+A).
function divisaoPorComp(a, stats) {
  const nomes = [].concat(stats);
  const valor = l => nomes.reduce((t, n) => t + (a.porComp[l][n] || 0), 0);
  const ligas = Object.keys(a.porComp).sort((x, y) => {
    const o = Object.keys(COMPETICOES);
    return (o.indexOf(x) + 1 || 99) - (o.indexOf(y) + 1 || 99);
  });
  const partes = ligas
    .filter(l => valor(l))
    .map(l => `${competicao({ liga: l, ligaNome: estado.jogos.find(j => j.liga === l)?.ligaNome })} ${valor(l)}`);
  return partes.join(' · ');
}

function ordenar(lista, chaves) {
  const cmp = (x, y) => {
    for (const k of chaves) {
      const d = COLUNAS_JOG[k].v(y) - COLUNAS_JOG[k].v(x);
      if (d) return d;
    }
    return 0;
  };
  // desempate que não muda a posição: menos jogos primeiro (quando J não é o critério), depois o nome
  return lista.sort((x, y) => cmp(x, y)
    || (chaves.includes('j') ? 0 : x.j - y.j)
    || x.nome.localeCompare(y.nome, 'pt-BR'));
}

function criarRanking(def, chaveVisao, jogadores) {
  const chaves = ordemJog[chaveVisao] ? [ordemJog[chaveVisao]] : def.chaves;
  const lista = ordenar(jogadores.filter(def.filtro), chaves);
  const todos = estado.campeonato === 'todos';

  const cartao = document.createElement('section');
  cartao.className = 'cartao ranking' + (def.largo ? ' largo' : '');
  const h = document.createElement('h3');
  h.textContent = def.titulo;
  cartao.append(h);

  if (!lista.length) {
    const p = document.createElement('p');
    p.className = 'sem';
    p.textContent = def.vazio;
    cartao.append(p);
    return cartao;
  }

  const tabela = document.createElement('table');
  const cab = tabela.createTHead().insertRow();
  for (const id of ['#', 'Nome', ...def.colunas]) {
    const th = document.createElement('th');
    th.scope = 'col';
    const col = COLUNAS_JOG[id];
    if (!col) {
      th.textContent = id;
    } else {
      th.title = col.nome;
      if (id === chaves[0]) th.setAttribute('aria-sort', 'descending');
      if (def.ordenavel) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = col.rot + (id === chaves[0] ? ' ↓' : '');
        b.setAttribute('aria-label', `Ordenar por ${col.nome.toLowerCase()}`);
        b.addEventListener('click', () => {
          ordemJog[chaveVisao] = id;
          renderizarJogadores();
        });
        th.append(b);
      } else {
        th.textContent = col.rot;
      }
    }
    cab.append(th);
  }

  const corpo = tabela.createTBody();
  let posicao = 0;
  lista.forEach((a, i) => {
    const anterior = lista[i - 1];
    const empate = anterior && chaves.every(k => COLUNAS_JOG[k].v(a) === COLUNAS_JOG[k].v(anterior));
    if (!empate) posicao = i + 1;
    const tr = corpo.insertRow();
    tr.insertCell().textContent = empate ? '' : posicao;
    tr.insertCell().textContent = a.nome;
    for (const id of def.colunas) {
      const col = COLUNAS_JOG[id];
      const td = tr.insertCell();
      const v = col.v(a);
      td.textContent = nf(v, 0);
      if (id === chaves[0]) td.className = 'chave';
      // em "Todos", passar o mouse mostra de que campeonato veio cada gol, assistência ou cartão
      if (todos && col.porComp && v) {
        const div = divisaoPorComp(a, col.porComp);
        if (div.includes('·')) td.title = div;
      }
    }
  });
  cartao.append(tabela);
  return cartao;
}

function mensagemJogadores(texto, tentar) {
  const d = document.createElement('div');
  d.className = 'cartao jogadores-vazio';
  const s = document.createElement('span');
  s.textContent = texto;
  d.append(s);
  if (tentar) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'botao-texto';
    b.textContent = 'Tentar de novo';
    b.addEventListener('click', carregar);
    d.append(b);
  }
  return d;
}

function renderizarJogadores() {
  const raiz = $('jogadores');
  raiz.replaceChildren();
  if (estado.aba !== 'jogadores') return;

  if (estado.progresso && !estado.jogos.length) {
    const { feitos, total } = estado.progresso;
    raiz.append(mensagemJogadores(total ? `Carregando jogos… ${feitos} de ${total}` : 'Buscando a agenda do Palmeiras…'));
    return;
  }
  if (estado.erro && !estado.jogos.length) {
    raiz.append(mensagemJogadores(`Não foi possível falar com a ESPN (${estado.erro}).`, true));
    return;
  }

  const { jogadores } = agregarJogadores(jogosVisiveis());
  if (!jogadores.length) {
    raiz.append(mensagemJogadores('Nenhum jogo com escalação nesta seleção ainda.'));
    return;
  }
  const defs = VISOES_JOG[estado.visao];
  const grade = document.createElement('div');
  grade.className = 'rankings' + (defs.length === 1 ? ' unico' : '');
  for (const def of defs) grade.append(criarRanking(def, estado.visao, jogadores));
  raiz.append(grade);
}

// Linha sob o título da aba
function descricaoJogadores() {
  const { semEscalacao } = agregarJogadores(jogosVisiveis());
  const frases = [];
  if (estado.campeonato === 'todos') {
    frases.push('Soma de todos os campeonatos da temporada. Nos números sublinhados, passe o mouse para ver a divisão por campeonato.');
  }
  if (semEscalacao) {
    frases.push(`${semEscalacao} ${semEscalacao === 1 ? 'jogo não tem' : 'jogos não têm'} escalação na ESPN e ${semEscalacao === 1 ? 'ficou' : 'ficaram'} de fora.`);
  }
  if (vivoVisivel()) frases.push('O jogo em andamento entra na soma quando terminar.');
  return frases.join(' ');
}
