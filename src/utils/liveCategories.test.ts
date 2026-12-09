import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyLiveChannel, footballChannelPriority, isFootballRelevantChannel, sortCategoriesByOrder } from './liveCategories.ts';

test('classifyLiveChannel separates sports, globo, streaming brands, 24h blocks, and networks cleanly', () => {
  assert.equal(classifyLiveChannel('TV Globo Sao Paulo (720p)', 'Undefined').id, 'globo');
  assert.equal(classifyLiveChannel('TV Bahia (1080i)', 'Abertos · Variados').id, 'globo');
  assert.equal(classifyLiveChannel('NOVELAS GLOBOPLAY FHD', 'CANAIS: NOVELAS GLOBOPLAY ✨').id, 'telenovelas');
  assert.equal(classifyLiveChannel('TNT NOVELAS HD', 'CANAIS: VARIEDADES').id, 'telenovelas');
  assert.equal(classifyLiveChannel('GLOBO NEWS FHD', 'CANAIS: NOTÍCIAS ✨').id, 'noticias');
  assert.equal(classifyLiveChannel('SPORTV 2 FHD', 'CANAIS: SPORTV ⚽').id, 'sportv');
  assert.equal(classifyLiveChannel('BAND SPORTS HD', 'CANAIS: ESPORTES ⚽').id, 'bandsports');
  assert.equal(classifyLiveChannel('BAND SP FHD', 'CANAIS: BAND ✨').id, 'band');
  assert.equal(classifyLiveChannel('COMBATE FHD', 'CANAIS: ESPORTES ⚽').id, 'lutas');
  assert.equal(classifyLiveChannel('TVMatic Fight (720p)', 'Sports').id, 'lutas');
  assert.equal(classifyLiveChannel('CAZÉ TV HD', 'CANAIS: PPV / ESPORTES ⚽').id, 'cazetv');
  assert.equal(classifyLiveChannel('NOSSO FUTEBOL 01', 'CANAIS: PPV / ESPORTES ⚽').id, 'futebol');
  assert.equal(classifyLiveChannel('PARAMOUNT + 1', 'CANAIS: PARAMOUNT + LIBERTADORES ⚽').id, 'paramount');
  assert.equal(classifyLiveChannel('PRIME VIDEO 02', 'CANAIS: PRIME VIDEO ⚽').id, 'primevideo');
  assert.equal(classifyLiveChannel('TELECINE PREMIUM FHD', 'CANAIS: TELECINE ✨').id, 'telecine');
  assert.equal(classifyLiveChannel('HBO 2 FHD', 'CANAIS: HBO ✨').id, 'hbo');
  assert.equal(classifyLiveChannel('Disney Channel Latin America Panregional HD', 'Abertos · Animação').id, 'disney');
  assert.equal(classifyLiveChannel('PREMIERE CLUBES HD', 'CANAIS: PREMIERE ⚽').id, 'premiere');
  assert.equal(classifyLiveChannel('ESPN 4 (Brazil)', 'Abertos · Esportes').id, 'espn');
  assert.equal(classifyLiveChannel('DISCOVERY KIDS FHD', 'CANAIS: INFANTIS ✨').id, 'infantil');
  assert.equal(classifyLiveChannel('DISCOVERY CHANNEL FHD', 'CANAIS: DISCOVERY ✨').id, 'discovery');
  assert.equal(classifyLiveChannel('FOOD NETWOORK', 'CANAIS: VARIEDADES ✨').id, 'discovery');
  assert.equal(classifyLiveChannel('HISTORY HD', 'CANAIS: DOCUMENTÁRIOS ✨').id, 'documentarios');
  assert.equal(classifyLiveChannel('ARTE 1 HD', 'CANAIS: FILMES E SÉRIES ✨').id, 'documentarios');
  assert.equal(classifyLiveChannel('CURTA', 'CANAIS: VARIEDADES ✨').id, 'documentarios');
  assert.equal(classifyLiveChannel('Pluto TV Anime BR', 'Abertos · Animação').id, 'animes24h');
  assert.equal(classifyLiveChannel('Comedy Central Brasil', 'Abertos · Entretenimento').id, 'comedia24h');
  assert.equal(classifyLiveChannel('Pluto TV Series Acao', 'Abertos · Entretenimento').id, 'series24h');
  assert.equal(classifyLiveChannel('MULTISHOW FHD', 'CANAIS: VARIEDADES').id, 'musica');
  assert.equal(classifyLiveChannel('CNN Portugal', 'Abertos · Notícias').id, 'portugal');
  assert.equal(classifyLiveChannel('RECORD NSC SANTA CATARINA HD', 'CANAIS: RECORD ✨').id, 'record');
  assert.equal(classifyLiveChannel('GNT (1080p)', 'News').id, 'variedades');
  assert.equal(classifyLiveChannel('TV Camara (Brazil)', 'News').id, 'abertos');
  assert.equal(classifyLiveChannel('OFF FHD', 'CANAIS: VARIEDADES ✨').id, 'esportes');
  assert.equal(classifyLiveChannel('TCM 10 HD', 'Abertos · Notícias').id, 'noticias');
  assert.equal(classifyLiveChannel('Primer TV', 'Abertos · Variados').id, 'variedades');
});

test('sortCategoriesByOrder preserves consistent sidebar ordering', () => {
  const ordered = sortCategoriesByOrder([
    classifyLiveChannel('TELECINE ACTION HD', ''),
    classifyLiveChannel('HBO FHD', 'Filmes'),
    classifyLiveChannel('TV Globo Sao Paulo', ''),
    classifyLiveChannel('COMBATE HD', ''),
    classifyLiveChannel('CAZE TV HD', ''),
    classifyLiveChannel('NOSSO FUTEBOL 01', ''),
  ]);
  assert.deepEqual(
    ordered.map((c) => c.id),
    ['futebol', 'globo', 'lutas', 'telecine', 'hbo', 'cazetv']
  );
});

test('a categoria Futebol inclui transmissões e emissoras esportivas sem remover suas categorias', () => {
  assert.equal(isFootballRelevantChannel('NOSSO FUTEBOL 01', 'futebol'), true);
  assert.equal(isFootballRelevantChannel('ESPN 4 (Brazil)', 'espn'), true);
  assert.equal(isFootballRelevantChannel('Paris Premiere', 'premiere'), false);
  assert.ok(footballChannelPriority('13h00 | Time A x Time B', 'futebol') > footballChannelPriority('ESPN 4', 'espn'));
});
