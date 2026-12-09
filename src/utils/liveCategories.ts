export interface Category {
  id: string;
  name: string;
  adult: boolean;
}

export interface CategoryBucket extends Category {
  order: number;
}

const CATEGORY_DEFS: Record<string, CategoryBucket> = {
  futebol: { id: 'futebol', name: '⚽ Futebol', adult: false, order: 10 },
  globo: { id: 'globo', name: '🌐 Globo', adult: false, order: 20 },
  record: { id: 'record', name: '📺 Record TV', adult: false, order: 30 },
  sbt: { id: 'sbt', name: '📺 SBT', adult: false, order: 40 },
  band: { id: 'band', name: '📺 Band', adult: false, order: 50 },
  abertos: { id: 'abertos', name: '📺 Abertos', adult: false, order: 60 },
  noticias: { id: 'noticias', name: '📰 Notícias', adult: false, order: 70 },
  infantil: { id: 'infantil', name: '🧸 Infantil', adult: false, order: 80 },
  bandsports: { id: 'bandsports', name: '🏟️ Band Sports', adult: false, order: 90 },
  sportv: { id: 'sportv', name: '🏟️ SporTV', adult: false, order: 100 },
  espn: { id: 'espn', name: '🏟️ ESPN', adult: false, order: 110 },
  premiere: { id: 'premiere', name: '🏆 Premiere FC', adult: false, order: 120 },
  esportes: { id: 'esportes', name: '⚽ Esportes PPV', adult: false, order: 130 },
  lutas: { id: 'lutas', name: '🥊 Lutas - UFC / Combate', adult: false, order: 140 },
  variedades: { id: 'variedades', name: '🎭 Variedades', adult: false, order: 150 },
  documentarios: { id: 'documentarios', name: '🌍 Documentários', adult: false, order: 160 },
  discovery: { id: 'discovery', name: '🐯 Discovery', adult: false, order: 170 },
  filmes: { id: 'filmes', name: '🎬 Filmes e Séries', adult: false, order: 180 },
  telecine: { id: 'telecine', name: '🍿 Telecine', adult: false, order: 190 },
  hbo: { id: 'hbo', name: '🎞️ HBO', adult: false, order: 200 },
  cazetv: { id: 'cazetv', name: '📱 Cazé TV', adult: false, order: 210 },
  disney: { id: 'disney', name: '🏰 Disney+', adult: false, order: 220 },
  primevideo: { id: 'primevideo', name: '📦 Prime Video', adult: false, order: 230 },
  paramount: { id: 'paramount', name: '⛰️ Paramount+', adult: false, order: 240 },
  telenovelas: { id: 'telenovelas', name: '💕 Telenovelas', adult: false, order: 250 },
  religiosos: { id: 'religiosos', name: '🙏 Religioso', adult: false, order: 260 },
  comedia24h: { id: 'comedia24h', name: '😂 24 Horas • Comédia', adult: false, order: 270 },
  series24h: { id: 'series24h', name: '📺 24 Horas • Séries', adult: false, order: 280 },
  animes24h: { id: 'animes24h', name: '🍥 24 Horas • Animes', adult: false, order: 290 },
  musica: { id: 'musica', name: '🎤 Música & Shows', adult: false, order: 300 },
  portugal: { id: 'portugal', name: '🇵🇹 Canais • Portugal', adult: false, order: 310 },
  adulto: { id: 'adulto', name: '🔞 Adultos +18', adult: true, order: 999 },
};

export function getCategoryBucketById(id: string): CategoryBucket | undefined {
  return CATEGORY_DEFS[id];
}

function normForMatch(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyLiveChannel(rawTitle: string, rawGroup: string): CategoryBucket {
  const title = normForMatch(rawTitle);
  const group = normForMatch(rawGroup);
  const combined = `${title} ${group}`;

  // 1. Adulto (+18) always isolated first
  if (/(adult|adulto|\+18|18\+|xxx|porn|sexy hot|playboy|venus|prive)/i.test(combined)) {
    return CATEGORY_DEFS.adulto;
  }

  // 2. Specific Portugal channels (Canais • Portugal)
  if (
    /\b(portugal|sic tv|sic alta|sic replay|tvi ficcao|v\+ tvi|cmtv|canal 11)\b/.test(title) ||
    /portugal/.test(group)
  ) {
    return CATEGORY_DEFS.portugal;
  }

  // 3. Dedicated streaming / PPV / premium movie brands (Telecine, HBO, Caze TV, Prime Video, Paramount+, Disney+)
  if (/\btelecine\b/.test(title) || /\btelecine\b/.test(group)) {
    return CATEGORY_DEFS.telecine;
  }
  if (/\bhbo\b/.test(title) || /\bhbo\b/.test(group)) {
    return CATEGORY_DEFS.hbo;
  }
  if (/\bcaze\s*tv\b/.test(title)) {
    return CATEGORY_DEFS.cazetv;
  }
  if (/\bprime video\s*\d+/.test(title) || /prime video/.test(group)) {
    return CATEGORY_DEFS.primevideo;
  }
  if (/\bparamount\s*\+\s*\d+/.test(title) || /libertadores/.test(group)) {
    return CATEGORY_DEFS.paramount;
  }
  if (/\bdisney\b/.test(title) || /\bdisney\b/.test(group)) {
    return CATEGORY_DEFS.disney;
  }

  // 4. Telenovelas (Globoplay Novelas, TNT Novelas, Pluto TV Novelas)
  if (/\bnovelas?\b/.test(title) || /novelas/.test(group)) {
    return CATEGORY_DEFS.telenovelas;
  }

  // 5. Specific sports networks (Band Sports, SporTV, ESPN, Premiere, Lutas)
  if (/\bband\s*sports?\b/.test(title)) {
    return CATEGORY_DEFS.bandsports;
  }
  if (/\bsport\s*tv\b|\bsportv\b/.test(title) || /\bsportv\b/.test(group)) {
    return CATEGORY_DEFS.sportv;
  }
  if (/\bespn\b/.test(title) || /\bespn\b/.test(group)) {
    return CATEGORY_DEFS.espn;
  }
  if (/\bpremiere\b/.test(title) || /\bpremiere\b/.test(group)) {
    return CATEGORY_DEFS.premiere;
  }
  if (
    /\b(combate|ufc|boxe|mma|wrestl)\b/.test(title) ||
    /\btvmatic fight\b/.test(title) ||
    /pluto tv filmes de luta/.test(title) ||
    /\blutas?\b/.test(group)
  ) {
    return CATEGORY_DEFS.lutas;
  }

  // 6. Futebol & Matchday PPV
  if (
    /fifa\+/.test(title) ||
    /\b(nosso futebol|canal goat|ge tv|n sports|futebol|canal do inter|paulistao|brasileirao|libertadores)\b/.test(
      title
    )
  ) {
    return CATEGORY_DEFS.futebol;
  }

  // 7. Other sports / PPV
  if (
    /\b(dazn|sportynet|canal off|off|woohoo|pluto tv esportes|red bull tv)\b/.test(title) ||
    /\b(esportes?|sports?|ppv)\b/.test(group)
  ) {
    return CATEGORY_DEFS.esportes;
  }

  // 8. 24 Horas • Animes (before general Infantil)
  if (
    /\b(pluto tv anime|naruto|one piece|dragon ball|tokusato|cavaleiros do zodiaco)\b/.test(
      title
    ) ||
    /\banimes?\b/.test(group)
  ) {
    return CATEGORY_DEFS.animes24h;
  }

  // 9. 24 Horas • Comedia (before Infantil/Filmes so South Park, Comedy Central, Pluto Comedia land together)
  if (
    /\b(comedy central|south park|failarmy|kenan & kel|diff'rent strokes|pluto tv cine comedia|pluto tv series comedia|fora tedio|tvmatic comedy|tvmatic funny)\b/.test(
      title
    ) ||
    /\bcomedia\b/.test(group)
  ) {
    return CATEGORY_DEFS.comedia24h;
  }

  // 10. Infantil (checked before Discovery so Discovery Kids & SBT Kids land in Infantil)
  if (
    /\b(cartoon|discovery kids|nickelodeon|nick\s*jr|nickonline|gloob|gloobinho|toons?cast|ra tim bum|boomerang|dreamworks|zoomoo|sbt kids|adult swim|pluto tv kids|pluto tv anim|pluto tv junior|pluto tv desenhos|turma da monica|bob esponja|avatar: a lenda de aang|babyfirst|box kids|reino infantil|oggy|the pet collective|icarly)\b/.test(
      title
    ) ||
    /\b(infantil|infantis|kids|animation|animacao)\b/.test(group)
  ) {
    return CATEGORY_DEFS.infantil;
  }

  // 11. Explicit News networks by title (before Globo/Record/SBT/Band)
  if (
    /\b(globo\s*news|cnn|band\s*news|record\s*news|sbt\s*news|jovem pan|bbc|bloomberg|euronews|cnbc|canal rural|agromais|terra\s*viva|bm&c|times brasil|aratu on|tv a folha|tvideonews|j3news)\b/.test(
      title
    ) ||
    /^veja\+?\s*tv/.test(title)
  ) {
    return CATEGORY_DEFS.noticias;
  }

  // 12. Major Brazilian Networks (Globo, Record, SBT, Band)
  if (
    /\b(tv\s*globo|rede\s*globo|globoplay|eptv|rbs tv|rpc\b|nsc tv|vanguarda|tribuna|intertv|anhanguera|verdes mares|tv liberal|rede amazonica|tv morena|tv mirante|centro america|tv bahia|tv fronteira)\b/.test(
      title
    ) ||
    /^globo\b/.test(title) ||
    /globoplay/.test(group)
  ) {
    return CATEGORY_DEFS.globo;
  }
  if (/^record\b|\brecord\s*tv\b|\brecordtv\b/.test(title) || /\brecord\b/.test(group)) {
    return CATEGORY_DEFS.record;
  }
  if (/^sbt\b|\bsbt\b/.test(title) || /\bsbt\b/.test(group)) {
    return CATEGORY_DEFS.sbt;
  }
  if (/^band\b|\bbandeirantes\b/.test(title) || /\bband\b/.test(group)) {
    return CATEGORY_DEFS.band;
  }

  // 13. Open / Public Brazilian Channels (checked before generic News group fallback)
  if (
    /\b(redetv|rede tv|cultura|tv brasil|tv gazeta|tv senado|tv camara|tv justica|tv diario|canal do boi|canal futura|futura|tv escola|canal gov|redevida|cnt|rede brasil|tv uniao|tv meio|rede meio|tv a critica|rede minas|tve\b|tv assembleia|canal educacao|canal saude|sesc tv|tv parana turismo|rede ngt|tv aldeia|tv comunitaria)\b/.test(
      title
    ) ||
    /^canais:\s*abertos|\blegislative\b/.test(group)
  ) {
    return CATEGORY_DEFS.abertos;
  }

  // 14. Religious
  if (
    /\b(aparecida|cancao nova|rede vida|novo tempo|pai eterno|boa vontade|evangelizar|gospel|igreja|rit tv|tv mundial|tv terco|tv terceiro anjo|tv universal|seculo 21|crista|jesus|boas novas|rede familia|plenitude tv|tv mana|impd tv|sbn tv|adb tv|angel tv|despertar tv|fonte tv|kk tv|mana igreja)\b/.test(
      title
    ) ||
    /\b(religioso|religiosos|religious)\b/.test(group)
  ) {
    return CATEGORY_DEFS.religiosos;
  }

  // 15. Discovery Family (Discovery / Animal Planet / TLC / HGTV / Food Network / Investigacao Discovery)
  if (
    /\b(discovery|animal planet|investigacao|hgtv|tlc|food\s*netwoo?rk)\b/.test(title) ||
    /\bdiscovery\b/.test(group)
  ) {
    return CATEGORY_DEFS.discovery;
  }

  // 16. Documentaries & Culture (checked before Filmes so Arte 1 stays in Documentarios)
  if (
    /\bcurta!?/.test(title) ||
    /\b(history|nat geo|national geographic|arte 1|modo viagem|travel box|tastemade|smithsonian|pluto tv historia|pluto tv natureza|pluto tv misterios|pluto tv viagens|pluto tv aliens|pluto tv animais|pluto tv policial|pluto tv negocio|detetives medicos|o encantador de caes|pronto-socorro)\b/.test(
      title
    ) ||
    /\b(documentarios|documentary)\b/.test(group)
  ) {
    return CATEGORY_DEFS.documentarios;
  }

  // 17. 24 Horas • Series (Pluto TV Series & classic 24h series feeds)
  if (
    /\b(pluto tv series|csi|ncis|macgyver|star trek|jornada nas estrelas|tv series|numbers)\b/.test(
      title
    )
  ) {
    return CATEGORY_DEFS.series24h;
  }

  // 18. Movies & Series (general channels)
  if (
    /\b(warner|tnt|axn|a&e|amc|cinemax|megapix|space|sony|universal|studio universal|star channel|fx|syfy|cine sky|canal brasil|paramount network|lifetime|pluto tv cine|pluto tv filmes|pluto tv bang bang|pluto tv netmovies|pluto tv terror|pluto tv ficcao|mytime movie|cindie|kuriakos cine|adrenalina pura|cine)\b/.test(
      title
    ) ||
    /\btcm\b(?!\s*10)/.test(title) ||
    /\b(filmes|series|movies|cinema|cine sky|classic)\b/.test(group)
  ) {
    return CATEGORY_DEFS.filmes;
  }

  // 19. Musica & Shows
  if (
    /\b(bis|multishow|mtv|trace|music|musica|fm|sertanejo|pagode|klb|retro music|kpoptv|mcm pop|mcm top|muzangala|rfptv|xite|tiktok radio|pluto tv shows)\b/.test(
      title
    ) ||
    /\b(musica|music|shows)\b/.test(group)
  ) {
    return CATEGORY_DEFS.musica;
  }

  // 20. Variedades override before group-based News fallback
  if (/\b(gnt|e!|fish tv)\b/.test(title)) {
    return CATEGORY_DEFS.variedades;
  }

  // 21. Group-based News fallback
  if (/\b(noticias|news)\b/.test(group) || /\btcm\s*10\b/.test(title)) {
    return CATEGORY_DEFS.noticias;
  }

  // 22. Fallback -> Variedades
  return CATEGORY_DEFS.variedades;
}

export function sortCategoriesByOrder(cats: CategoryBucket[]): Category[] {
  return [...cats]
    .sort((a, b) => a.order - b.order)
    .map(({ id, name, adult }) => ({ id, name, adult }));
}

export function isFootballRelevantChannel(name: string, categoryId: string): boolean {
  if (categoryId === 'futebol') return true;
  return ['sportv', 'espn', 'premiere', 'bandsports', 'cazetv'].includes(categoryId) &&
    /^(?:SporTV|SPORTV|ESPN|PREMIERE|CAZÉ|CAZE|Band Sports|PT:\s*SPORT TV)/i.test(name);
}

export function footballChannelPriority(name: string, categoryId: string): number {
  if (/\b\d{1,2}h\d{2}\b.*\bx\b/i.test(name)) return 100;
  if (/NOSSO FUTEBOL/i.test(name)) return 90;
  const base = categoryId === 'futebol' ? 70
    : categoryId === 'sportv' ? 50
      : categoryId === 'premiere' ? 45
        : categoryId === 'espn' ? 40
          : 30;
  return base + (/Brasil|Portuguese|GE TV|N Sports|GOAT/i.test(name) ? 5 : 0) -
    (/French|Not 24\/7/i.test(name) ? 10 : 0);
}
