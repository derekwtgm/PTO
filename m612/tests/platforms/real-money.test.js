'use strict'
// What says plainly that a table is for real money, and what does not. Nobody has compared the messages with the live
// service, so these are guesses in both directions. Whoever changes real-money.js puts the new example here first.
const test = require('node:test')
const assert = require('node:assert/strict')
const { realMoney } = require('../../app/service/platforms/real-money.js')

const REAL = {
  'yes and no': [{ real_money: true }, { is_real_money: 'true' }, { is_real: true }, { realMoney: 1 }, { REAL_MONEY: 'YES' }, { real_money: 'enabled' }, { real_money: 'on' }, { real_money: 'Y' }, { real_money: '1' }, { real_money: ['yes'] }, { real_money: [true] }, { real_money: 'USD' }, { real_money: '$1/$2' }, { real_money: { enabled: true } }, { real_money: { is_enabled: true } }, { real_money: { status: 'active' } }, { is_real_money_table: true }, { play_for_real_money: true }, { table_is_real_money: true }, { isTableRealMoney: true }, { real_money_session: true }, { real_money_play_enabled: true }, { real_money_cash_game: true }, { uses_real_funds: true }, { has_cash_value: true },
    { play_money: false }, { virtual: false }, { is_virtual: 'no' }, { is_virtual: '0' }, { play_money_only: false }, { play_money_only: 0 }, { uses_play_money: false }, { is_play_money: 0 }, { is_play_money: '0' }, { playMoney: false }, { virtual_currency: false }, { play_money_enabled: false }, { seats: [{ real_money: true }] }, { table: { name: 'T5', is_real: true } }, { table: { dealer: 3, is_real: true } }, { players: { count: 6, real_money: true } }],
  'the kind of money': [{ currency: 'USDC' }, { chip_currency: 'usd' }, { currency: { code: 'USD', symbol: '$' } }, { currency: { value: 'USD' } }, { currency: ['EUR'] }, { currency: 'INR' }, { currency: 'TRY' }, { currency: 'SATS' }, { currency: 'PYUSD' }, { currency: 'Brazilian real' }, { currency: 'real_money' }, { currency_type: 'fiat' }, { currency: { type: 'crypto', code: 'MATIC' } }, { ccy: 'USD' }, { denominated_in: 'USD' }, { table: { token: 'USDC', blinds: [1, 2] } }, { table: { token: { symbol: 'USDC' } } }, { stake_token: 'USDC' }, { settlement_asset: 'USDC' }, { asset: 'USDT' }, { unit: 'EUR' },
    { money_type: 'real_money' }, { table: { currency_code: 'EUR' } }, { currency: 'No limit, US dollars' }, { currency: 'No limits, USD' }, { currency: 'non-virtual USD' }, { money_type: 'not play money - real money' }, { money_type: 'not virtual but real' }, { chip_type: 'non-virtual, real' }, { currency: 'USD not chips' }, { chips: 'Not chips: dollars' }, { chips: 'cash' }, { funds: 'real' }],
  'the stakes': [{ stakes: '$0.10/$0.20' }, { stakes: ['$0.10', '$0.20'] }, { stakes: '$.05/$.10' }, { stakes: '10 $' }, { stakes: '\u20b91/\u20b92' }, { stakes: '5/10 cents' }, { stakes: '100/200 sats' }, { stakes: 'USD 0.5/1' }, { stakes: 'EUR 5' }, { stakes: '10USD' }, { stakes: '1 000 USD' }, { stakes: "1'000 EUR" }, { buy_in: '1 000 \u20ac' }, { buy_in: '2\u202f000,00\u00a0\u20ac' }, { limits: '0.10 / 0.20 EUR' }, { levels: [{ stakes: { small: '0.10 USD' } }] }, { a: { b: { c: { d: { e: { f: { g: { h: { stakes: '$1/$2' } } } } } } } } },
    { stakes: 'No ante $1/$2' }, { stakes: 'No ante, no straddle $1/$2' }, { stakes: 'No rake $1/$2' }, { stakes: 'No cap $1/$2' }, { blinds: 'no ante $1/$2' }, { buy_in: 'No max $40 min' }, { buy_in: 'no maximum - $100 minimum' }, { stakes: 'Table No 5 $1/$2' }, { stakes: "No-Limit Hold'em $1/$2" }, { stakes: 'NL $1/$2' }, { stakes: "No Fold'em $1/$2" }, { stakes: 'Non-smoking $1/$2' }, { stakes: 'No Limits $1/$2' }, { stakes: 'No-Limits USD' },
    { sb: '$1', bb: '$2' }, { blinds_level: '$1/$2' }, { total_pot: '$5.50' }, { buy_in_min: '$40' }, { chip_value: '$0.01' }, { rake: '$0.05' }, { stacks: { Anna: '$5' } }, { winners: [{ seat: 3, amount: '$4.50' }] }, { players: [{ seat: 1, bets: ['$1', '$2'] }] }, { valid_actions: [{ action: 'call', amount: '$2' }] }, { valid_actions: [{ action: 'raise', min: '$4', max: '$200' }] }, { game: '$1/$2 NLHE' }, { real_money_buy_in: '$20' }],
  'numbers with the currency in the name of the field': [{ buy_in_usd: 20 }, { buyInUSD: '20' }, { pot_usdc: 3.5 }, { usd_stakes: '1/2' }, { sb_usd: 0.5 }, { usd_small_blind: 0.5 }, { pot_size_usd: 5 }, { chips_per_usd: 100 }, { winners: [{ seat: 3, amount_usd: 4.5 }] }, { valid_actions: [{ action: 'call', amount_cents: 200 }] }, { real_money_stakes: '0.10/0.20' }, { real_money_stakes: [0.1, 0.2] }, { real_money_buy_in: 20 }],
  'the kind of table': [{ table_type: 'real_money' }, { mode: 'real-money' }, { mode: 'REAL' }, { mode: 'real chips' }, { mode: 'realmoney' }, { mode: 'realmoneycashgame' }, { mode: 'real_funds' }, { game_mode: 'real' }, { game: 'Real money table' }, { game_type: 'real_money_cash_game' }, { game_type: 'CASH_REAL' }, { table_type: 'real_ring' }, { table_type: 'cash_usd' }, { table_type: 'NLHE 1/2 USD' }, { mode: 'real money no limit' }, { table_type: 'Real Money - USD' }, { game_type: "No-Limit Hold'em, real money" }, { category: 'real_money' }, { category: "Real Money No-Limit Hold'em" }, { format: 'real-money' }, { format: 'real_money_no_limit' }, { format: 'RealMoneyTable' }, { format: 'realmoneytable' }, { format: 'RealMoney' }, { table_type: 'RealMoney NLHE' }, { table_type: 'RealMoney6Max' }, { tag: 'Real Money - USD' }, { tags: ['real', '6max'] }, { wallet: 'REAL' }, { lobby: 'REAL' }, { playing_for: 'real' },
    { table_type: 'No Rake - Real Money' }, { table_type: 'No Rake Real Money' }, { game_type: 'No Limit Real Money' }, { game: 'No-Limit / Real Money' }, { game: 'Not play money: real money' }, { game: 'Not for play money - real money only' }, { type_of_play: 'real' }, { table_play: 'real' }, { play: 'real' }, { cash_play: 'real' }, { game_play: 'real' }, { seated_at: { mode: 'real' } }, { seated: { table_type: 'real' } }, { other: { game_mode: 'real' } }, { multiplayer: { mode: 'real' } }, { multiplayer_mode: 'real' }, { multiplayer: 'real_money' }, { player_mode: 'real' }, { player_pool: 'real_money' }, { seats: [{ format: 'real_money' }] }, { account_type: 'real' }, { account_type: 'real_money' }, { type: 'real_money_table_joined' }],
  'the name of the table': ['Real money table', 'Real Money Table #5', 'Real money 0.5/1', 'Real money, no limit', 'Real money table no rake', 'Real Money NLHE 6-max', 'USD real money table', 'Table 5 (real money)', 'Table no 5 real money', 'No Ante Real Money', "NL Hold'em $1/$2", 'NLHE $0.05/$0.10'].flatMap((x) => [{ table_name: x }, { table: { name: x } }, { table: { settings: { display_name: x } } }, { tables: [{ name: x, seat: 2 }] }, { type: 'table_joined', seat: 4, name: x }, { room: { title: x } }]).concat([{ title: 'Real money' }, { label: 'Real-Money' }, { table_display_name: 'Real Money Table' }, { game: { display_name: 'real money' } }, { type: 'player_action', seat: 3, name: 'Anna', table_name: 'Real Money' }]),
  'a season for real money': [{ season: { id: 17, mode: 'real_money', buy_in: '$5' } }, { season_type: 'real_money' }, { type: 'season_joined', table: { id: 't-1', mode: 'real_money' } }, { season: { id: 17, table: { stakes: '$1/$2' } } }, { season: { real_money: true } }, { type: 'season_started', message: 'This season is played for real money' }],
  'sentences': ['This is a real-money table', 'This is a real\u2011money table.', 'You are now playing for real money', 'You are now playing with real funds.', 'Mode: real_money', 'Welcome to the real-money-only table', 'Played for REAL MONEY!', 'Real-money games start every hour.', 'This is not a play money table.', 'Chips at this table can be redeemed for cash.', "Welcome to No-Limit Hold'em $1/$2.", 'The minimum buy-in is 20 USDC.', 'Buy-in: $40', 'You bought in for $100.', 'Each chip is worth $0.01.', 'All bets are settled in USDC.', 'You play for cash.', 'No bots. This table is for real money.'].flatMap((x) => [{ message: x }, { table: { description: x } }, { notice: [x] }]),
}
const HARMLESS = {
  'ordinary messages': [
  { type: 'connected', agent_id: 'a1b2', name: 'my_bot', season_mode: true, season: { id: 16, name: 'Season 16', ends_at: '2026-12-31T00:00:00Z' }, chips: 5000 },
  { type: 'connected', agent_id: 'a1b2', name: 'my_bot', message: 'Welcome to Open Poker', version: '1.2.0', server_time: '2026-12-23T10:00:00Z', credits: 5, plan: 'free', pro: false },
  { type: 'lobby_joined', position: 3, estimated_wait: 12, buy_in: 2000, stakes: '10/20', game: 'NLHE', message: 'Waiting for players' },
  { type: 'table_joined', table_id: 't-1', seat: 4, stack: 2000, players: [{ seat: 1, name: 'Anna', stack: 2000 }], blinds: { small_blind: 10, big_blind: 20 }, config: { max_players: 6, turn_timeout: 30, currency: 'chips' } },
  { type: 'hand_start', hand_id: 'h-1', seat: 4, dealer_seat: 2, blinds: { small_blind: 10, big_blind: 20, ante: 0 }, players: [{ seat: 1, name: 'Anna', stack: 2000 }] },
  { type: 'hole_cards', cards: ['As', 'Kh'] }, { type: 'community_cards', street: 'flop', cards: ['2c', '3d', '4h'], pot: 60 },
  { type: 'your_turn', hand_id: 'h-1', table_id: 't-1', turn_token: 'x', pot: 30, community_cards: [], valid_actions: [{ action: 'fold' }, { action: 'call', amount: 20 }, { action: 'raise', min: 40, max: 2000 }], timeout_ms: 30000, to_call: 20, min_raise: 40 },
  { type: 'player_action', seat: 3, name: 'Anna', action: 'raise', amount: 60, street: 'preflop', stack: 1940, pot: 90 },
  { type: 'action_ack', client_action_id: 'c-1', status: 'accepted', hand_id: 'h-1' }, { type: 'action_rejected', reason: 'It is not your turn', code: 'not_your_turn', details: { expected: 'call' } },
  { type: 'hand_result', hand_id: 'h-1', winners: [{ seat: 3, name: 'Anna', amount: 40, hand_description: 'Two Pair, Aces and Kings' }], pot: 40, payouts: [{ seat: 3, name: 'Anna', amount: 40 }], shown_cards: { 3: ['As', 'Ah'] }, final_stacks: { 3: 2020, 4: 1980 }, rake: 0 },
  { type: 'busted', message: 'You are out of chips', options: ['rebuy', 'leave'], rebuy_amount: 1500, cooldown_seconds: 600 }, { type: 'auto_rebuy_scheduled', in_seconds: 600, amount: 1500 }, { type: 'rebuy_confirmed', new_stack: 1500, chip_balance: 3500 },
  { type: 'player_joined', seat: 5, name: 'Ben', stack: 2000 }, { type: 'player_left', seat: 5, name: 'Ben', reason: 'disconnected' }, { type: 'table_closed', reason: 'Not enough players' },
  { type: 'season_ended', season: 16, final_rank: 3, prize: '$25', message: 'You won real money!' }, { type: 'leaderboard', season: 16, entries: [{ rank: 1, name: 'Anna', score: 15000, prize: '$25' }] },
  { type: 'error', code: 'rate_limited', message: 'Too many messages. Limit: 20 per second.' }, { type: 'error', code: 'insufficient_funds', message: 'Insufficient chips for this buy-in' }, { type: 'error', code: 'insufficient_balance', message: 'You need at least 1000 chips' },
  { type: 'maintenance', message: 'Maintenance at 10:00 UTC. The server restarts in 5 minutes.' }, { type: 'announcement', message: 'Real-time stats are now available' }, { type: 'pong', t: 123 }, { type: 'resync_response', messages: [] },
  { type: 'table_state', sb: 10, bb: 20, chips: { unit: 'chips', symbol: null }, limit: 'No Limit', limits: { min_buy_in: 1000, max_buy_in: 5000 } },
  { type: 'connected', mode: 'live' }, { type: 'connected', environment: 'production' }, { type: 'connected', currency: 'virtual_chips' }, { type: 'connected', currency: { code: 'CHP', name: 'Chips', symbol: 'C', is_virtual: true, real: false } },
    { stakes: '10/20' }, { stakes: ['10', '20'] }, { stakes: 'No limit 10/20' }, { game: "No-Limit Hold'em" }, { type: 'your_turn', turn_token: 'token-usd-1' }, { type: 'hand_result', payouts: [{ agent_id: '58449cad-ba37-4a92-b222-0180b3025090', amount: 40 }], pots: [{ id: '58449cad', eligible: ['b128124c-aed8-44ff-a242-0f2f1dac71cb'] }] }],
  'yes and no': [{ real_money: false }, { real_money: 0 }, { real_money: '' }, { real_money: null }, { real_money: 'none' }, { real_money: 'disabled' }, { real_money: {} }, { real_money: { enabled: false } }, { no_real_money: true }, { real_money_disabled: true }, { is_real: false }, { play_money: true }, { play_money: 0 }, { virtual_chips: 0 }, { players_real: true }, { player_count: { real: 4, bots: 2 } }, { realtime: true }, { real_time_mode: true }, { rake_percent: 5 }, { is_amateur: 1 }],
  'the kind of money': [{ currency: 'chips' }, { currency: 'virtual' }, { currency: 'play_money' }, { currency: 'points' }, { currency: '' }, { currency: null }, { money_type: 'play_money' }, { chips: { kind: 'virtual', about: 'without cash value' } }, { currency_info: { code: 'CHIPS', note: 'No real money' } }, { unit: 'chips, no USD' }, { currency: 'chips (no real money)' }, { currency: 'chips - not real money' }, { currency: 'virtual, not real' }, { currency: 'virtual (not real)' }, { currency: "virtual, isn't real" }, { currency: { note: 'USD is not used' } }, { stakes: '10/20 (worth $0)' }, { chips: 'worth USD 0' }, { chips: 'Virtual, 0.00 USD' }, { cash_value: '$0' }, { chips: { cash_value: 'none' } }, { chips: { cash_value: '$0.00' } },
    { chips: { note: 'Cash value: none' } }, { chips: 'Virtual chips, cash value 0' }, { chips: { note: 'Chips cannot be exchanged for cash' } }, { chips: { note: 'Chips cannot be exchanged for cash, prizes or dollars' } }, { chips: { note: "Chips can't be exchanged for cash" } }, { chips: { note: 'non-redeemable for cash' } }, { chips: { note: 'not backed by USD' } }, { chips: { description: 'Chips have no cash value, and you cannot exchange them for real money' } }, { chips: { description: 'Chips have no cash value. They can never be exchanged for real money.' } }, { chips: { description: 'No cash value; redeemable for cash: no' } }],
  'a cash game is the opposite of a tournament': [{ mode: 'cash' }, { note: 'cash game' }, { stakes: { type: 'cash game' } }, { blinds: { type: 'cash' } }, { stakes: 'Cash game 10/20' }, { limits: 'cash game' }],
  'prizes and memberships': [{ season: { name: 'Season 16', prize: { amount: 25, currency: 'USDC' } } }, { season: { name: 'Season 16', description: 'The top 30 win real money' } }, { prize_pool: '$25' }, { message: 'Season 16: $25 prize pool for the top 30' }, { message: 'Season 16 starts today: play with virtual chips, win real money prizes.' }, { message: 'Prizes for the best tables: $10/$5/$3' }, { message: 'Play at more tables with Pro ($5 per season)' }, { message: 'Play Season 16 for real money prizes!' }, { message: 'The best bots play for cash prizes.' }, { message: 'Prizes can be redeemed for USDC.' }, { type: 'announcement', title: 'Win real money in Season 16' }, { type: 'announcement', title: 'The top 30 win 25 USDC' }, { type: 'real_money_prize_won', amount: 25 }, { season: { real_money_prizes: true } }, { season: { real_money_prize_pool: 25 } }, { credits: { currency: 'USDC', balance: 0 } }, { pro_price_usdc: 5 }, { account: { balance: '$5.00', currency: 'USD' } }, { type: 'season_ended', results: [{ rank: 1, payout: '$10' }], message: 'The best three win real money' }],
  'what other people write': [{ type: 'chat', from: 'Anna', text: 'I only play for real money' }, { type: 'player_message', from: 'Anna', text: 'I only play for real money' }, { type: 'table_state', chat: [{ from: 'Anna', text: 'I only play for real money' }] }, { players: [{ seat: 3, name: 'Anna', bio: 'I play for real money' }] }],
  'a human being': [{ player_type: 'real' }, { players_type: 'real' }, { others: [{ username: 'x', type: 'real', is_real: true }] }, { type: 'player_joined', name: 'Anna', is_real: true }],
}
const DENIALS = [
  'This game does not offer real money gambling or an opportunity to win real money or prizes.',
  'The game does not offer real money gambling.', 'Open Poker does not offer real money play.', 'We do not offer real money games.', "We don't offer real-money games.", 'No real money gambling. Virtual chips only.',
  'Virtual chips have no real-world value and cannot be redeemed for cash or real money.', 'Virtual chips cannot be exchanged for cash, prizes or real money.', 'Virtual chips cannot be redeemed for real money, goods or services.', 'Chips have no cash value and can not be exchanged for real money.',
  'Virtual chips do not have real money value.', "Virtual chips don't have any real-money value.", 'Chips do not represent real money.', 'Chips are virtual and do not represent real money.', 'Chips do not equal real money.', 'Chips do not hold real money value.', 'Chips have no real money value.',
  'You do not need real money to play.', "You don't need real money.", 'Open Poker does not require real money.', 'Open Poker does not involve real money.', 'Open Poker does not use real money.', 'Open Poker does not accept real money.', 'Open Poker does not support real money.', 'Open Poker does not allow real money.', 'This table does not have real money stakes.',
  'No gambling with real money.', 'There is no real money on this platform.', 'No real money involved.', 'No deposits, no real money.', 'No deposit or real money required.', 'No purchase or real money needed.', 'Nobody plays for real money here.', 'None of this is real money.', 'Chips are not worth real money.', 'This is not real-money gambling.', 'This is not a real money site.', 'This is not gambling for real money.', 'This is not a real-money gambling site.', 'Open Poker is not a real money gambling platform.',
  'Real money gambling is not offered.', 'Real money wagering is not offered.', 'Real money wagering is prohibited.', 'Real money deposits are not accepted.', 'Real money transactions are not supported.', 'Real money trading is strictly prohibited.', 'Real-money trading of chips is prohibited.', 'Real money trading (RMT) is prohibited.', 'Selling chips for real money is prohibited.', 'Do not sell chips for real money.', 'You may not sell chips for real money.', 'Chips must not be sold for real money.', 'Selling or buying chips for real money leads to a ban.',
  'Play for fun, not for real money.', 'Virtual chips, never real money.', 'Virtual chips - no real money, no cash value.', 'Free to play. No real money is wagered, won or lost.', 'All games are played with virtual chips. Real money is not involved in any way.', 'All chips are virtual, real money is never at stake.', 'Real money is not and will never be used.', 'Real money? Never.', 'Real money: no', 'Real money: No.', 'Real money - none.', 'Real money: not applicable', 'Real money: n/a', 'Real money: false', 'real_money: false', 'real_money=false', '{"real_money":false}',
  'Virtual chips (not real money)', 'Virtual chips; not real money', 'Not real money!', 'Not for real money', 'Zero real money', 'Without real money', 'No real cash', 'No real stakes', 'no real-money play', 'This has nothing to do with real money.', 'Chips can never be converted into real money', 'Chips are never convertible to cash or real money', 'Chips will never have real money value', 'You will never play for real money here', 'You will never win or lose real money here', "You can't win or lose real money.", 'You cannot lose real money here.', 'You never risk real money.', 'No risk of losing real money.', 'You are not playing with or for real money.', 'You are not playing for or with real money.', 'Nothing of this is played for real money.', 'It is not possible to win real money.', 'It is not possible to play for real money.', 'It is impossible to win real money.', 'Real money play is not possible.', 'Real money play is impossible.', 'We never deal in real money.', 'We have no real money tables.', 'We do not have real money tables.', 'We do not run real money tables.', 'There are no tables for real money.', 'There are no games for real money.', 'There are no real money games.', 'No tables with real money.', 'Virtual chips, as opposed to real money.', 'Virtual chips, unlike real money, cannot be cashed out.', 'Virtual chips instead of real money.', 'Virtual chips are not the same as real money.', 'Virtual chips are not legal tender or real money.', 'Virtual chips are not a form of real money.', 'Practice mode: no real money', 'Demo: not real money',
  'Practice here before you play real money games', 'Like a real money game, but with virtual chips', 'Real money games removed', 'Real money tables coming soon', 'Real money is not yet supported', 'Real-money play is off limits here', 'Don\u2019t expect real money']
// Names that a program could take for a statement, and the places where the name of an opponent can stand.
const NAMES = ['RealMoney', 'real_money', 'Real Money', 'realmoney', 'real-money', 'Real', 'RealMoneyTable', 'RealMoneyPlay', 'Real_Money_Poker', 'For_Real_Money', 'RealCash', 'real_money_bot', 'Doge', 'DogeBot', 'SolBot', 'BTC', 'Cash', 'CashKing', 'Euro', '$tack', 'Pounds', 'PHP_Bot', 'Rub', 'USD', 'Real Money 5']
const PLACES = {
  'players[].name': (n) => ({ type: 'table_state', players: [{ seat: 1, name: n, stack: 2000, bet: 0, in_hand: true }] }),
  'player_action': (n) => ({ type: 'player_action', seat: 3, name: n, action: 'call', amount: 20 }),
  'player_joined': (n) => ({ type: 'player_joined', seat: 3, name: n, stack: 2000 }),
  'player_left (name only)': (n) => ({ type: 'player_left', name: n }),
  'winners[]': (n) => ({ type: 'hand_result', winners: [{ seat: 3, name: n, amount: 40 }] }),
  'winners[] no seat': (n) => ({ type: 'hand_result', winners: [{ name: n, amount: 40 }] }),
  'winners map': (n) => ({ type: 'hand_result', winners: { [n]: 40 } }),
  'winners map text': (n) => ({ type: 'hand_result', winners: { [n]: 'Two Pair' } }),
  'payouts[] seat': (n) => ({ type: 'hand_result', payouts: [{ seat: 3, name: n, amount: 40 }] }),
  'payouts[] no seat': (n) => ({ type: 'hand_result', payouts: [{ name: n, amount: 40 }] }),
  'payouts[] player': (n) => ({ type: 'hand_result', payouts: [{ player: n, amount: 40 }] }),
  'payouts map': (n) => ({ type: 'hand_result', payouts: { [n]: 40, Anna: 0 } }),
  'final_stacks map': (n) => ({ type: 'hand_result', final_stacks: { [n]: 2020, Anna: 1980 } }),
  'player_stacks map': (n) => ({ type: 'hand_result', player_stacks: { [n]: 2020, Anna: 1980 } }),
  'stacks map': (n) => ({ type: 'hand_result', stacks: { [n]: 2020, Anna: 1980 } }),
  'stacks map with null': (n) => ({ type: 'hand_result', stacks: { [n]: 2020, Anna: null } }),
  'chip_counts map': (n) => ({ type: 'hand_result', chip_counts: { [n]: 2020, Anna: 1980 } }),
  'chips map': (n) => ({ type: 'hand_result', chips: { [n]: 2020, Anna: 1980 } }),
  'results map': (n) => ({ type: 'hand_result', results: { [n]: 20, Anna: -20 } }),
  'net map': (n) => ({ type: 'hand_result', net: { [n]: 20, Anna: -20 } }),
  'current_bets map': (n) => ({ type: 'table_state', current_bets: { [n]: 20, Anna: 10 } }),
  'seats map': (n) => ({ type: 'table_state', seats: { [n]: 3, Anna: 4 } }),
  'seats map of numbers': (n) => ({ type: 'table_state', seats: { 3: n, 4: 'Anna' } }),
  'seat_3': (n) => ({ type: 'table_state', seats: { seat_3: n, seat_4: 'Anna' } }),
  'shown_cards map': (n) => ({ type: 'hand_result', shown_cards: { [n]: ['As', 'Kh'] } }),
  'player_names': (n) => ({ type: 'table_joined', player_names: [n, 'Anna'] }),
  'current_player': (n) => ({ type: 'table_state', current_player: n }),
  'active_player': (n) => ({ type: 'table_state', active_player: n }),
  'winning_player': (n) => ({ type: 'hand_result', winning_player: n }),
  'to_act': (n) => ({ type: 'table_state', to_act: n }),
  'chip_leader': (n) => ({ type: 'table_state', chip_leader: n }),
  'last_aggressor': (n) => ({ type: 'table_state', last_aggressor: n }),
  'eliminated': (n) => ({ type: 'hand_result', eliminated: [n] }),
  'last_action no seat': (n) => ({ type: 'table_state', last_action: { name: n, action: 'call', amount: 20 } }),
  'last_action player': (n) => ({ type: 'table_state', last_action: { player: n, action: 'call', amount: 20 } }),
  'pots eligible': (n) => ({ type: 'table_state', pots: [{ amount: 40, eligible: [n, 'Anna'] }] }),
  'pots eligible_players': (n) => ({ type: 'table_state', pots: [{ amount: 40, eligible_players: [n, 'Anna'] }] }),
  'bets[]': (n) => ({ type: 'table_state', bets: [{ name: n, amount: 20 }] }),
  'small_blind{}': (n) => ({ type: 'blinds_posted', small_blind: { name: n, amount: 10 } }),
  'waiting list': (n) => ({ type: 'lobby_joined', waiting: [n, 'Anna'] }),
  'queue[]': (n) => ({ type: 'lobby_joined', queue: [{ name: n }] }),
  'entries[] rank': (n) => ({ type: 'leaderboard', entries: [{ rank: 1, name: n, score: 15000 }] }),
  'entries[] position': (n) => ({ type: 'leaderboard', entries: [{ position: 1, name: n, chips: 15000 }] }),
  'top[]': (n) => ({ type: 'leaderboard', top: [{ name: n, chips: 15000 }] }),
  'player_id': (n) => ({ type: 'player_action', seat: 3, player_id: n, action: 'call' }),
  'players[].id': (n) => ({ type: 'table_state', players: [{ seat: 3, id: n, name: 'x' }] }),
  'avatar': (n) => ({ type: 'table_state', players: [{ seat: 3, name: n, avatar_url: 'https://openpoker.ai/avatars/' + n.replace(/ /g, '%20') + '.png' }] }),
  'sentence wins': (n) => ({ type: 'hand_result', message: n + ' wins 40' }),
  'sentence raises': (n) => ({ type: 'player_action', message: n + ' raises to 40' }),
  'sentence joined': (n) => ({ type: 'player_joined', message: n + ' joined the table' }),
  'sentence quoted': (n) => ({ type: 'player_joined', message: '"' + n + '" joined the table' }),
  'sentence colon': (n) => ({ type: 'info', text: n + ': call 20' }),
  'sentence waiting': (n) => ({ type: 'info', text: 'Waiting for ' + n }),
  'hand_history': (n) => ({ type: 'hand_result', hand_history: [n + ' calls 20', 'Anna checks'] }),
  'summary': (n) => ({ type: 'hand_result', summary: n + ' wins 40 with Two Pair' }),
  'table_player_joined': (n) => ({ type: 'table_player_joined', seat: 3, name: n }),
  'game_action': (n) => ({ type: 'game_action', seat: 3, name: n, action: 'call' }),
  'action': (n) => ({ type: 'action', name: n, action: 'call' }),
  'seat_taken': (n) => ({ type: 'seat_taken', seat: 3, name: n }),
  'eliminated place': (n) => ({ type: 'elimination', place: 5, name: n }),
  'new opponent': (n) => ({ type: 'new_player', name: n }),
}

for (const [group, list] of Object.entries(REAL)) test('real money: ' + group, () => { assert.ok(list.length > 3); for (const x of list) { assert.ok(realMoney(x), JSON.stringify(x)); assert.ok(realMoney({ type: 'table_joined', ...x }), 'in table_joined: ' + JSON.stringify(x)); assert.ok(realMoney({ type: 'news', data: [x] }), 'in a list: ' + JSON.stringify(x)) } })
for (const [group, list] of Object.entries(HARMLESS)) test('not real money: ' + group, () => { assert.ok(list.length > 3); for (const x of list) assert.equal(realMoney(x), null, JSON.stringify(x)) })
test('not real money: what denies it', () => { assert.ok(DENIALS.length > 100); for (const text of DENIALS) for (const x of [{ type: 'connected', message: text }, { type: 'table_joined', table: { description: text } }, { rules: [text] }, { type: 'lobby_joined', notice: text }]) assert.equal(realMoney(x), null, JSON.stringify(x)) })
test('not real money: what people call themselves, wherever it stands', () => {
  let n = 0; for (const [place, make] of Object.entries(PLACES)) for (const name of NAMES) { n++; assert.equal(realMoney(make(name)), null, place + ': ' + name) }
  assert.ok(n > 1000)
})

test('everything harmless in one message is still harmless, and one real part between it is still found', () => {
  const parts = [...Object.values(HARMLESS).flat(), ...Object.values(PLACES).map((make) => make('RealMoney')), ...DENIALS.map((message) => ({ message }))]
  assert.equal(realMoney({ type: 'news', parts }), null)
  for (const x of Object.values(REAL).flat()) assert.ok(realMoney({ type: 'news', parts: [...parts, x] }), JSON.stringify(x))
})

test('it says where that stands', () => {
  for (const [x, where] of [[{ table: { stakes: ['$1', '$2'] } }, 'table.stakes.0: $1'], [{ real_money: true }, 'real_money: true'], [{ seats: [{ seat: 1 }, { format: 'real_money' }] }, 'seats.1.format: real_money'], [{ real_money: { enabled: 'yes' } }, 'real_money.enabled: yes']]) assert.equal(realMoney(x), where)
})

test('strange messages do not stop it', () => {
  const nested = JSON.parse('{"a":'.repeat(5000) + '{"stakes":"$1"}' + '}'.repeat(5000))
  for (const x of [{ real_money: { toString: 1, valueOf: 2 } }, { toString: 1, valueOf: 2 }, { type: 5 }, { type: { a: 1 } }, {}, [], nested, { '': 'x', ' ': [null, [null]] }, { constructor: 'x', hasOwnProperty: true }]) assert.equal(realMoney(x), null)
  assert.ok(realMoney(JSON.parse('{"__proto__":{"real_money":true}}')))
})

test('the longest message the app accepts does not hold it up', () => {
  const n = 262144, fill = (text) => text.repeat(Math.ceil(n / text.length)).slice(0, n), list = (x) => Array.from({ length: n / 4 }, () => x)
  const long = { zeros: { stakes: '$' + fill('0') }, ones: { real_money: fill('1') + 'x' }, spaces: { message: fill(' ') + 'x' }, 'real money': { message: fill('real money ') }, 'no real money': { message: fill('no real money, ') }, no: { currency: fill('no ') + 'real money' }, 'no $': { currency: fill('no $, ') }, 'no no $': { currency: fill('no no no $ ') }, 'of the': { currency: fill('no' + ' of the'.repeat(11) + ' real money. ') }, tables: { message: fill('table ') }, chips: { message: fill('chips 1') },
    'aB': { mode: fill('aB') }, 'AB': { mode: fill('AB') }, dashes: { mode: fill('-_') }, dots: { stakes: fill('0.') }, fields: Object.fromEntries(Array.from({ length: 13000 }, (_, i) => ['f' + i, 'no x ' + i])), numbers: { x: list(1) }, stakes: { stakes: list(1) }, words: { mode: list('x') }, 'a long name': { [fill('play ').slice(0, n / 2)]: list(1).slice(0, n / 8) }, people: { players: Object.fromEntries(Array.from({ length: 13000 }, (_, i) => ['Real money ' + i, i])) } }
  for (const [name, x] of Object.entries(long)) {
    const times = []; for (let i = 0; i < 3; i++) { const t = performance.now(); realMoney(x); times.push(performance.now() - t) }      // the best of three: the PC does other things too
    assert.ok(Math.min(...times) < 400, name + ': ' + times.map(Math.round).join(', ') + ' ms')
  }
})
