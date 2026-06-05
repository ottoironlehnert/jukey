// Lightweight i18n. Two locales (en, pt-PT) keyed by short ids.
// This module is safe to import from both server and client components.
// For server-side `getLocale()` (reads next/headers), import from
// `@/lib/i18n-server`. Keeping the headers import out of this file lets
// client bundles stay headers-free.
//
// Keys cover the customer flow only. Admin + venue dashboard stay English
// for MVP — owners are PT speakers but the dashboard sees < 5 users.

export type Locale = 'en' | 'pt-PT';
export const LOCALES: Locale[] = ['en', 'pt-PT'];
export const DEFAULT_LOCALE: Locale = 'en';

const EN = {
  // Customer venue page
  'venue.add_a_song': 'Add a song',
  'venue.min_bid_label': 'Min bid right now',
  'venue.queue_empty_summary': 'Empty queue — first bid plays immediately.',
  'venue.queue_depth_summary': (n: number) =>
    `${n} song${n === 1 ? '' : 's'} ahead of an empty slot.`,
  'venue.up_next': 'Up next',
  'venue.queue_empty_title': 'Quiet for a sec — queue is empty.',
  'venue.queue_empty_body': 'First bid plays straight away. Tap Add a song above and pick anything.',
  'venue.you_label': 'you',
  'venue.live_label': 'live',
  'venue.outbid_title': 'You were outbid',
  'venue.outbid_cta': 'Re-outbid →',
  'venue.outbid_body': (title: string, cents: number) =>
    `${title} is now at €${(cents / 100).toFixed(2)}. Your credits are back.`,

  // Search
  'search.title': 'Find a song',
  'search.placeholder': 'Search YouTube — song, artist, album',
  'search.searching': 'Searching…',
  'search.empty_hint_title': 'What do you want to hear?',
  'search.empty_hint_body':
    "Type a song, artist, or vibe. Anything on YouTube is fair game — some bars block certain artists, you'll see if so.",
  'search.no_results':
    'Nothing on YouTube matches that. Try a different spelling, or pick a related song.',
  'search.bid_cta': 'Bid',

  // Bid screen
  'bid.title': 'Place a bid',
  'bid.your_bid_label': 'Your bid',
  'bid.balance_intro': 'You have',
  'bid.balance_top_up_link': 'Top up',
  'bid.bid_cta': 'Bid €{amount}',
  'bid.placing': 'Placing bid…',
  'bid.insufficient': 'Not enough credits — top up first.',
  'bid.below_min': 'Bid too low — minimum is €{min}',
  'bid.outbid_mid_flight':
    'Someone bid €{current} a split second before you — bid €{min} or higher to take the slot.',
  'bid.network_failed': "Couldn't reach the server. Check your connection and try again.",
  'bid.outbidding_current':
    'Current top bid: €{current}. To outbid, you need €{min} or more.',
  'bid.holding_slot':
    'You currently hold this slot at €{current}. Raise your own bid for €{min}+.',

  // Wallet
  'wallet.title': 'Wallet',
  'wallet.balance_label': 'Your balance',
  'wallet.purchase_success':
    "Payment received. Credits arrive within a few seconds — refresh if you don't see them yet.",
  'wallet.purchase_cancelled': 'Purchase cancelled. No charge was made.',
  'wallet.insufficient_warning':
    "You didn't have enough credits for that bid. Top up below.",
  'wallet.top_up': 'Top up',
  'wallet.payments_note':
    'Payments processed by Stripe. Credits never expire.',
  'wallet.redirecting': 'Redirecting to Stripe…',
  'wallet.bonus_prefix': 'bonus',

  // First-time overlay
  'onboard.welcome_prefix': 'Welcome to',
  'onboard.title': 'Bid to play next.',
  'onboard.step1': 'Search any song.',
  'onboard.step2': 'Bid €0.50+ to queue it. The highest bid plays next.',
  'onboard.step3': 'If someone outbids you, your credits come straight back.',
  'onboard.cta': 'Got it',

  // Offline banner
  'offline.banner': "You're offline — waiting for the connection to come back.",

  // Generic
  'common.back': '← Back',
  'common.try_again': 'Try again',
};

const PT: typeof EN = {
  'venue.add_a_song': 'Adicionar música',
  'venue.min_bid_label': 'Licitação mínima agora',
  'venue.queue_empty_summary': 'Fila vazia — a primeira licitação toca já.',
  'venue.queue_depth_summary': (n: number) =>
    `${n} música${n === 1 ? '' : 's'} à frente da próxima vaga.`,
  'venue.up_next': 'A seguir',
  'venue.queue_empty_title': 'Calmaria — a fila está vazia.',
  'venue.queue_empty_body':
    'A primeira licitação toca imediatamente. Toca em Adicionar música e escolhe qualquer coisa.',
  'venue.you_label': 'tu',
  'venue.live_label': 'a tocar',
  'venue.outbid_title': 'Foste ultrapassado',
  'venue.outbid_cta': 'Voltar a licitar →',
  'venue.outbid_body': (title: string, cents: number) =>
    `${title} está agora a €${(cents / 100).toFixed(2)}. Os teus créditos já voltaram.`,

  'search.title': 'Encontra uma música',
  'search.placeholder': 'Pesquisa no YouTube — música, artista, álbum',
  'search.searching': 'A procurar…',
  'search.empty_hint_title': 'O que queres ouvir?',
  'search.empty_hint_body':
    'Escreve uma música, artista ou vibe. Tudo o que existe no YouTube serve — alguns bares bloqueiam certos artistas, verás se for o caso.',
  'search.no_results':
    'Nada no YouTube corresponde a isso. Tenta outra ortografia, ou escolhe uma música parecida.',
  'search.bid_cta': 'Licitar',

  'bid.title': 'Faz uma licitação',
  'bid.your_bid_label': 'A tua licitação',
  'bid.balance_intro': 'Tens',
  'bid.balance_top_up_link': 'Carregar',
  'bid.bid_cta': 'Licitar €{amount}',
  'bid.placing': 'A licitar…',
  'bid.insufficient': 'Créditos insuficientes — carrega primeiro.',
  'bid.below_min': 'Licitação demasiado baixa — mínimo €{min}',
  'bid.outbid_mid_flight':
    'Alguém licitou €{current} um segundo antes de ti — licita €{min} ou mais para apanhar a vaga.',
  'bid.network_failed': 'Não conseguimos chegar ao servidor. Verifica a ligação e tenta de novo.',
  'bid.outbidding_current':
    'Licitação mais alta agora: €{current}. Para ultrapassar precisas de €{min} ou mais.',
  'bid.holding_slot':
    'Tens esta vaga agora a €{current}. Sobe a tua licitação para €{min} ou mais.',

  'wallet.title': 'Carteira',
  'wallet.balance_label': 'O teu saldo',
  'wallet.purchase_success':
    'Pagamento recebido. Os créditos chegam em segundos — atualiza se ainda não aparecerem.',
  'wallet.purchase_cancelled': 'Compra cancelada. Não foste cobrado.',
  'wallet.insufficient_warning':
    'Não tinhas créditos suficientes para essa licitação. Carrega em baixo.',
  'wallet.top_up': 'Carregar',
  'wallet.payments_note':
    'Pagamentos processados pelo Stripe. Os créditos nunca expiram.',
  'wallet.redirecting': 'A redirecionar para o Stripe…',
  'wallet.bonus_prefix': 'bónus',

  'onboard.welcome_prefix': 'Bem-vindo a',
  'onboard.title': 'Licita e toca a seguir.',
  'onboard.step1': 'Pesquisa qualquer música.',
  'onboard.step2': 'Licita €0,50+ para entrar na fila. A licitação mais alta toca a seguir.',
  'onboard.step3': 'Se te ultrapassarem, recuperas os teus créditos imediatamente.',
  'onboard.cta': 'Entendido',

  'offline.banner': 'Estás offline — a aguardar que a ligação volte.',

  'common.back': '← Voltar',
  'common.try_again': 'Tentar de novo',
};

const STRINGS: Record<Locale, typeof EN> = { en: EN, 'pt-PT': PT };

export type StringKey = keyof typeof EN;

type Value = typeof EN[keyof typeof EN];

export function tr(
  locale: Locale,
  key: StringKey,
  vars?: Record<string, string | number>,
): string {
  const dict = STRINGS[locale] ?? STRINGS[DEFAULT_LOCALE];
  const raw: Value = dict[key];
  // Function-valued strings — caller passes args via vars.* or as first arg.
  if (typeof raw === 'function') {
    // We treat positional args from vars in the order they appear in the
    // original signature. For simplicity, the function-keyed strings here
    // are only used internally where the caller passes explicit args.
    // Fall back to a string conversion.
    return String(raw);
  }
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_m, k) => String(vars[k] ?? `{${k}}`));
}

// (Server-side getLocale() lives in @/lib/i18n-server. Importing it from a
// client component is a build error — that file uses next/headers.)

// Function-valued helpers — easier to call than going through tr() for the
// few keys that need formatting beyond simple var interp.
export function trQueueDepthSummary(locale: Locale, n: number): string {
  const fn = STRINGS[locale]['venue.queue_depth_summary'];
  return typeof fn === 'function' ? fn(n) : String(fn);
}

export function trOutbidBody(
  locale: Locale,
  title: string,
  cents: number,
): string {
  const fn = STRINGS[locale]['venue.outbid_body'];
  return typeof fn === 'function' ? fn(title, cents) : String(fn);
}
